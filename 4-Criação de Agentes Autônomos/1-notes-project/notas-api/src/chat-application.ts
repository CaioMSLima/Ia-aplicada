import { SummaryCoordinator, type SummaryCoordinatorOptions } from "./service/summary-coordinator.js";
import { LlmHistorySummarizer, type HistorySummarizer } from "./service/history-summarizer.js";
import { ChatConfigurationError } from "./domain/llm.js";
import type { createOpsTools } from "./agents/tools.js";
import { OpsChat } from "./service/ops-chat.js";
import { ConversationChat } from "./service/conversation-chat.js";
import { LocalChatResponder } from "./service/local-chat-responder.js";
import type { LlmStrategyOptions } from "./service/llm-chat-strategy.js";
import { OpenRouterClient } from "./llm/openrouter-client.js";
import { resolveChatConfig, type ChatEnvironment } from "./llm/config.js";
import type { ModelClient } from "./llm/model-client.js";
import type { ChatStrategy, TurnRunner } from "./service/chat-contracts.js";
import type { ConversationStore } from "./store/conversation-store.js";
import { SqliteConversationStore } from "./store/sqlite-conversation-store.js";

import { SqliteMemoryStore, type MemoryStore, type Embedder } from "./memory-store.js";
import { LearningReflector } from "./service/learning-reflector.js";
import { LearningSupervisor, type LearningSupervisorOptions } from "./service/learning-supervisor.js";
import { resolveContextBudgets, type ContextBudgets } from "./context/context-budget.js";
import { StructuredSupervisorModel, type SupervisorModel } from "./team/supervisor-model.js";
import { ProductionGraph } from "./graph/production-GraniteSpeechProcessor.js";
import { StructuredRouteModel, type RouteModel } from "./llm/route-model.js";
import type { ModelAdapterFactory, ModelSet } from "./llm/model.js";
import type { ChatConfig } from "./llm/config.js";
export interface ChatApplicationOptions {
  approvals?: import("./service/approval-service.js").ApprovalService;
  contextBudgets?: Partial<ContextBudgets>;
  summaryCoordinator?: SummaryCoordinator;
  summarizer?: HistorySummarizer;
  summaryOptions?: SummaryCoordinatorOptions;
  memoryStore?: MemoryStore;
  embedder?: Embedder;
  path?: string;
  conversationStore?: ConversationStore;
  strategy?: ChatStrategy;
  environment?: ChatEnvironment;
  modelClient?: ModelClient;
  routeModel?: RouteModel;
  supervisorModel?: SupervisorModel;
  modelFactory?: ModelAdapterFactory;
  llmOptions?: LlmStrategyOptions;
  learningSupervisor?: LearningSupervisor;
  learningOptions?: LearningSupervisorOptions & { enabled?: boolean };
}
/** Preflight is reusable by HTTP/CLI before opening their Ops resources. */
export function preflightChatApplication(options: ChatApplicationOptions): ChatConfig | undefined {
  if (options.strategy) return undefined;
  const config = resolveChatConfig(options.environment);
  if (config.mode === "llm" && config.modelFallback && (options.modelClient || options.routeModel || options.supervisorModel) && !options.modelFactory) {
    throw new ChatConfigurationError("modelFactory");
  }
  return config;
}
function graphModels(config: Extract<ChatConfig, { mode: "llm" }>, options: ChatApplicationOptions): ModelSet {
  const make = options.modelFactory ?? ((model: string) => ({
    client: new OpenRouterClient({ apiKey: config.apiKey, model }), routeModel: new StructuredRouteModel({ apiKey: config.apiKey, model }),
    supervisorModel: new StructuredSupervisorModel({ apiKey: config.apiKey, model }),
  }));
  const primary = make(config.model);
  return { primary: { ...primary, model: config.model,
    client: options.modelFactory ? primary.client : options.modelClient ?? primary.client,
    routeModel: options.modelFactory ? primary.routeModel : options.routeModel ?? primary.routeModel,
    supervisorModel: options.modelFactory ? primary.supervisorModel : options.supervisorModel ?? primary.supervisorModel },
    ...(config.modelFallback ? { fallback: { ...make(config.modelFallback), model: config.modelFallback } } : {}) };
}
export function resolveChatStrategy(tools: ReturnType<typeof createOpsTools>, options: ChatApplicationOptions): ChatStrategy | TurnRunner {
  if (options.strategy) return options.strategy;
  const config = preflightChatApplication(options)!;
  if (config.mode === "local") return new LocalChatResponder(new OpsChat(tools));
  const models = graphModels(config, options);
  return new ProductionGraph(models.primary.client, models.primary.routeModel, tools, models);
}
export function createChatApplication(tools: ReturnType<typeof createOpsTools>, options: ChatApplicationOptions = {}) {
  const contextBudgets = resolveContextBudgets(options.environment ?? process.env, options.contextBudgets);
  const config = preflightChatApplication(options);
  const client = options.modelClient ?? (config?.mode === "llm" ? new OpenRouterClient(config) : undefined);
  // The auxiliary client is never wrapped by the synchronous graph policy.
  const strategy = options.strategy ?? resolveChatStrategy(tools, options);
  const store = options.conversationStore ?? new SqliteConversationStore(options.path);
  let memories: MemoryStore;
  try { memories = options.memoryStore ?? new SqliteMemoryStore(options.path, options.embedder); }
  catch (error) { if (!options.conversationStore) store.close(); throw error; }
  const learning = options.learningSupervisor ?? ((options.learningOptions?.enabled ?? config?.mode === "llm") && client
    ? new LearningSupervisor(new LearningReflector(client), memories, options.learningOptions) : undefined);
  let summaries: SummaryCoordinator;
  try {
    let enabled = options.summaryOptions?.enabled;
    if (enabled === undefined && !options.summaryCoordinator && !options.strategy) {
      const raw = (options.environment ?? process.env).SUMMARIZATION_ENABLED;
      if (raw !== undefined && raw !== "0" && raw !== "1") throw new ChatConfigurationError("SUMMARIZATION_ENABLED");
      if (raw !== undefined) enabled = raw === "1";
    }
    summaries = options.summaryCoordinator ?? new SummaryCoordinator(store,
      options.summarizer ?? (client ? new LlmHistorySummarizer(client) : undefined), {
        ...options.summaryOptions,
        onDiagnostic: options.summaryOptions?.onDiagnostic ?? (event => { process.stderr.write(JSON.stringify({ type: "summary_error", ...event }) + "\n"); }),
        enabled: enabled ?? (!!options.summarizer || config?.mode === "llm"),
        onSummaryEvent: options.summaryOptions?.onSummaryEvent,
        onUnobservedSummaryEvent: options.summaryOptions?.onUnobservedSummaryEvent ?? (options.summaryOptions?.onSummaryEvent ? undefined : event => { process.stderr.write(JSON.stringify(event) + "\n"); }),
      });
  } catch(error) {
    void (options.learningSupervisor ? undefined : learning?.close());
    try { if (!options.memoryStore) memories.close(); } finally { if (!options.conversationStore) store.close(); }
    throw error;
  }
  const chat = new ConversationChat(store, strategy, memories, {
    limits: options.llmOptions?.limits, timeoutMs: options.llmOptions?.limits?.timeoutMs, clock: options.llmOptions?.clock, contextBudgets, approvals: options.approvals, serviceIds: () => tools.list_services.execute().map(s => s.id),
  }, learning, summaries);
  let closed = false;
  return { chat, memories, close: () => {
    if (closed) return;
    closed = true;
    if (!options.summaryCoordinator) summaries.close();
    try { void (options.learningSupervisor ? Promise.resolve() : learning?.close()); if (!options.memoryStore) memories.close(); }
    finally { if (!options.conversationStore) store.close(); }
  }, learning, summaries };
}
