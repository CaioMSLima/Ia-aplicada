import { z } from "zod";
import type { ConversationStore } from "../store/conversation-store.js";
import type { HistorySummarizer } from "./history-summarizer.js";
import { ChatExecution, type ExecutionClock } from "./chat-execution.js";
import { estimateTokens } from "../context/tokens.js";
import { observe, type TurnObservation } from "./turn-observation.js";
import { SUMMARY_BATCH, SummaryError, summaryTextSchema, summarizeEventSchema, summaryMetricsSchema,
  type SummarySnapshot, type SummaryMetrics, type SummaryUsage, type SummarizeEvent } from "../domain/conversation-summary.js";

export interface SummaryCoordinatorOptions {
  enabled?: boolean; timeoutMs?: number; cooldownMs?: number; capacity?: number; clock?: ExecutionClock;
  onSummaryEvent?: (event: SummarizeEvent) => void | Promise<void>;
  onUnobservedSummaryEvent?: (event: SummarizeEvent) => void | Promise<void>;
  onDiagnostic?: (event: { code: string; calls: number; promptTokens: number | null }) => void | Promise<void>;
}
interface Consumer { signal?: AbortSignal; active: boolean; check?: () => void }
interface Outcome extends SummaryUsage { status: "updated" | "conflict" | "failed"; event?: SummarizeEvent }
interface Entry {
  owner: SummaryCoordinator; controller: AbortController; consumers: Set<Consumer>;
  promise: Promise<Outcome>; settled: boolean; until: number; touched: number;
  observation?: TurnObservation;
  closeUsage?: () => void;
}
const registry = new Map<object | string, Map<string, Entry>>();
function remove(namespace: object | string, id: string, entry: Entry) {
  const map = registry.get(namespace);
  if (map?.get(id) !== entry) return;
  map.delete(id); if (!map.size) registry.delete(namespace);
}
const defaultClock: ExecutionClock = {
  now: () => performance.now(),
  schedule(callback, delay) { const timer = setTimeout(callback, delay); return () => clearTimeout(timer); },
};
export interface PreparedSummary {
  snapshot: SummarySnapshot; metrics: SummaryMetrics; event?: SummarizeEvent;
}
/** Coalescência é por processo/banco/conversa. CAS continua necessário entre processos. */
export class SummaryCoordinator {
  private closed = false;
  private readonly pending = new Set<Promise<Outcome>>();
  private readonly clock: ExecutionClock;
  private readonly capacity: number;
  private readonly timeout: number;
  private readonly cooldown: number;
  constructor(private readonly store: ConversationStore, private readonly summarizer?: HistorySummarizer,
    private readonly options: SummaryCoordinatorOptions = {}) {
    this.clock = options.clock ?? defaultClock;
    this.capacity = z.number().int().min(1).max(256).parse(options.capacity ?? 256);
    this.timeout = z.number().int().positive().max(30_000).parse(options.timeoutMs ?? 30_000);
    this.cooldown = z.number().int().nonnegative().parse(options.cooldownMs ?? 60_000);
  }
  private diagnostic(code: string, usage: SummaryUsage = { calls: 0, promptTokens: 0 }) {
    try { void Promise.resolve(this.options.onDiagnostic?.({ code, ...usage })).catch(() => {}); } catch { /* observer cannot change state */ }
  }
  private makeRoom(): boolean {
    const entries = [...registry].flatMap(([namespace, rows]) => [...rows].map(([id, entry]) => ({namespace,id,entry})));
    if (entries.length < this.capacity) return true;
    const oldest = entries.filter(item => item.entry.settled).sort((a,b) => a.entry.touched-b.entry.touched)[0];
    if (!oldest) return false;
    remove(oldest.namespace,oldest.id,oldest.entry); return true;
  }
  async prepare(conversationId: string, signal?: AbortSignal, check?: () => void, observation?:TurnObservation): Promise<PreparedSummary> {
    check?.();
    signal?.throwIfAborted();
    if (this.closed) throw new SummaryError("SUMMARY_CLOSED");
    const initial = this.store.summarySnapshot(conversationId);
    const answer = (status: SummaryMetrics["summaryStatus"], usage: SummaryUsage = { calls: 0, promptTokens: 0 },
      snapshot = initial, event?: SummarizeEvent): PreparedSummary => ({
        snapshot, metrics: summaryMetricsSchema.parse({summaryStatus:status,summaryCalls:usage.calls,summaryPromptTokens:usage.promptTokens}),
        ...(event ? {event} : {}),
      });
    if (!(this.options.enabled ?? !!this.summarizer)) return answer("disabled");
    if (initial.eligibleCount < SUMMARY_BATCH) return answer("not_due");
    const namespace = this.store.summaryNamespace;
    let entry = registry.get(namespace)?.get(conversationId);
    if (entry?.settled) {
      if (entry.until > this.clock.now()) { entry.touched = this.clock.now(); return answer("cooldown"); }
      remove(namespace,conversationId,entry); entry = undefined;
    }
    let owner = false;
    if (!entry) {
      if (!this.makeRoom()) { this.diagnostic("SUMMARY_CAPACITY"); return answer("failed"); }
      owner = true;
      entry = { owner:this,controller:new AbortController(),consumers:new Set(),promise:undefined!,settled:false,until:0,touched:this.clock.now(),observation };
      observe(observation,port=>{entry!.closeUsage=port.usage?.scope();if(!this.summarizer?.accountsUsage)port.usage?.incomplete();});
      const shared = entry;
      let map = registry.get(namespace); if (!map) { map=new Map();registry.set(namespace,map); }
      map.set(conversationId,shared);
      shared.promise = Promise.resolve().then(() => this.run(initial,shared)).finally(() => {
        shared.settled=true; shared.touched=this.clock.now();
        this.pending.delete(shared.promise);
        if (!shared.until || this.closed) remove(namespace,conversationId,shared);
      });
      this.pending.add(shared.promise);
    }
    const result = await this.consume(entry,signal,check);
    signal?.throwIfAborted();
    if (this.closed) throw new SummaryError("SUMMARY_CLOSED");
    // Do not run a second update if another turn advanced during the wait.
    const fresh = this.store.summarySnapshot(conversationId);
    return answer(owner ? result.status : "shared", owner ? result : undefined, fresh, owner ? result.event : undefined);
  }
  private consume(entry: Entry, signal?: AbortSignal, check?: () => void): Promise<Outcome> {
    const consumer: Consumer = {signal,active:true,check}; entry.consumers.add(consumer);
    return new Promise((resolve,reject) => {
      const cleanup = () => {
        if (!consumer.active) return;
        consumer.active=false; entry.consumers.delete(consumer); signal?.removeEventListener("abort",abort);
        if (!entry.settled && !entry.consumers.size) entry.controller.abort(new SummaryError("SUMMARY_CLOSED"));
      };
      const abort = () => { cleanup(); reject(signal!.reason); };
      if (signal?.aborted) abort(); else signal?.addEventListener("abort",abort,{once:true});
      entry.promise.then(value=>{cleanup();if(signal?.aborted)reject(signal.reason);else resolve(value);},
        error=>{cleanup();reject(error);});
    });
  }
  private async run(snapshot: SummarySnapshot, entry: Entry): Promise<Outcome> {
    let usage: SummaryUsage = {calls:0,promptTokens:0};
    let stage: "model" | "commit" = "model";
    const execution = new ChatExecution({ timeoutMs:this.timeout },this.clock,entry.controller.signal);
    try {
      execution.check();
      if (!snapshot.complete) throw new SummaryError("SUMMARY_INPUT_TOO_LARGE");
      if (!this.summarizer) throw new SummaryError("SUMMARY_PROVIDER_ERROR");
      const result = await execution.wait(() => this.summarizer!.summarize({
        previousSummary:snapshot.summary?.summary ?? null,messages:snapshot.eligible,
      },{signal:execution.signal,usage:entry.observation?.usage,onProgress:value=>{ const parsed=summaryMetricsSchema.safeParse({summaryCalls:value.calls,summaryPromptTokens:value.promptTokens,summaryStatus:"updated"}); if(parsed.success){usage={...value};observe(entry.observation,port=>port.updateMetrics({summaryCalls:usage.calls,summaryPromptTokens:usage.promptTokens}));} }}));
      const validUsage = summaryMetricsSchema.safeParse({summaryCalls:result.calls,summaryPromptTokens:result.promptTokens,summaryStatus:"updated"});
      if (!validUsage.success) throw new SummaryError("SUMMARY_INVALID_RESULT",0,null);
      usage={calls:result.calls,promptTokens:result.promptTokens};
      const parsedText = summaryTextSchema.safeParse(result.summary);
      if (!parsedText.success) throw new SummaryError("SUMMARY_INVALID_RESULT",usage.calls,usage.promptTokens);
      const text = parsedText.data;
      stage = "commit";
      execution.check();
      const committed = this.store.commitSummary(snapshot,text,{
        signal:execution.signal,canCommit:()=>!this.closed&&[...entry.consumers].some(c=>{
          try { c.check?.(); } catch { return false; }
          return c.active&&!c.signal?.aborted;
        }),
      });
      if (!committed.committed) return {...usage,status:"conflict"};
      const summary=committed.current!;
      const event=summarizeEventSchema.parse({type:"summarize",node:"contexto",conversationId:snapshot.conversationId,
        revision:summary.revision,throughSeq:summary.throughSeq,messageCount:snapshot.eligible.length,
        estimatedSummaryTokens:estimateTokens(text)});
      observe(entry.observation,port=>{port.recordTrace(event);port.updateMetrics({summaryCalls:usage.calls,summaryPromptTokens:usage.promptTokens,summaryStatus:"updated"});});
      try {
        void Promise.resolve(this.options.onSummaryEvent?.(event)).catch(()=>this.diagnostic("SUMMARY_OBSERVER_ERROR"));
        if(!entry.observation)void Promise.resolve(this.options.onUnobservedSummaryEvent?.(event)).catch(()=>this.diagnostic("SUMMARY_OBSERVER_ERROR"));
      }
      catch { this.diagnostic("SUMMARY_OBSERVER_ERROR"); }
      return {...usage,status:"updated",event};
    } catch(error) {
      if(error instanceof SummaryError) usage={calls:error.calls,promptTokens:error.promptTokens};
      // Started calls without a completed usage are unknown, not a fictional zero.
      if(execution.signal.aborted&&usage.calls)usage={...usage,promptTokens:null};
      entry.until=this.clock.now()+this.cooldown;
      const code=execution.signal.aborted?"SUMMARY_TIMEOUT":error instanceof SummaryError?error.code:stage === "model" ? "SUMMARY_PROVIDER_ERROR" : "SUMMARY_STORAGE_ERROR";
      this.diagnostic(code,usage);
      return {...usage,status:"failed"};
    } finally {entry.closeUsage?.();execution.close();}
  }
  close(): void {
    if(this.closed)return;this.closed=true;
    for(const [namespace,rows]of registry)for(const [id,entry]of rows){
      if(entry.owner!==this)continue;
      entry.controller.abort(new SummaryError("SUMMARY_CLOSED"));
      if(entry.settled)remove(namespace,id,entry);
    }
  }
  async drain(): Promise<void> { await Promise.allSettled([...this.pending]); }
}
