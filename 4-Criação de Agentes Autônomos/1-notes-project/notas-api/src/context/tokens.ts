import { z } from "zod";
import type { TurnObservation } from "../service/turn-observation.js";

/** Heurística em unidades UTF-16; não substitui o usage do provedor. */
export function estimateTokens(text: string): number { return Math.ceil(text.length / 4); }
export function estimateMessageTokens(message: unknown): number { return estimateTokens(JSON.stringify(message)); }

export const tokenCountSchema = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
export const contextSources = ["summary", "system", "history", "memories", "currentMessage", "toolDefinitions", "toolMessages"] as const;
export type ContextSource = typeof contextSources[number];
export const contextBreakdownSchema = z.strictObject({
  estimated: z.literal(true), method: z.literal("chars/4"), scope: z.literal("turn"),
  summary: tokenCountSchema, system: tokenCountSchema, history: tokenCountSchema, memories: tokenCountSchema,
  currentMessage: tokenCountSchema, toolDefinitions: tokenCountSchema, toolMessages: tokenCountSchema,
  total: tokenCountSchema,
}).refine(value => value.total === contextSources.reduce((sum, source) => sum + value[source], 0), "Total estimado incoerente.");
export type ContextBreakdown = z.infer<typeof contextBreakdownSchema>;
export interface ContextMetrics { promptTokens: number | null; contextBreakdown: ContextBreakdown }
export interface SourcedMessage<T> { message: T; source: Exclude<ContextSource, "toolDefinitions"> }
export function emptyContextBreakdown(): ContextBreakdown {
  return { estimated: true, method: "chars/4", scope: "turn", summary: 0, system: 0, history: 0, memories: 0,
    currentMessage: 0, toolDefinitions: 0, toolMessages: 0, total: 0 };
}

/** Um acumulador pertence a uma única execução, nunca ao cliente compartilhado. */
export class ContextMeter {
  constructor(private readonly observation?:TurnObservation) {}
  private pending=0;
  private publish(){try{this.observation?.updateMetrics({...this.metrics(),promptTokens:this.pending?null:this.promptTokens});}catch{/* observer cannot change metering */}}
  beginAttempt():void {this.pending++;this.publish();}
  endAttempt(value:unknown):void {this.recordUsage(value);this.pending=Math.max(0,this.pending-1);this.publish();}
  private promptTokens: number | null = 0;
  private readonly breakdown = emptyContextBreakdown();
  recordInput(messages: readonly SourcedMessage<unknown>[], tools: readonly unknown[]): void {
    for (const { message, source } of messages) this.breakdown[source] += estimateMessageTokens(message);
    if (tools.length) this.breakdown.toolDefinitions += estimateTokens(JSON.stringify(tools));
    this.breakdown.total = contextSources.reduce((sum, source) => sum + this.breakdown[source], 0);
    this.publish();
  }
  recordUsage(value: unknown): void {
    const parsed = tokenCountSchema.safeParse(value);
    if (this.promptTokens === null) return;
    if (!parsed.success || !Number.isSafeInteger(this.promptTokens + parsed.data)) this.promptTokens = null;
    else this.promptTokens += parsed.data;
  }
  recordStructuredDefinition(definition: unknown): void {
    this.breakdown.toolDefinitions += estimateTokens(JSON.stringify(definition));
    this.breakdown.total = contextSources.reduce((sum, source) => sum + this.breakdown[source], 0);
    this.publish();
  }
  metrics(): ContextMetrics {
    return { promptTokens: this.promptTokens, contextBreakdown: contextBreakdownSchema.parse(this.breakdown) };
  }
}
