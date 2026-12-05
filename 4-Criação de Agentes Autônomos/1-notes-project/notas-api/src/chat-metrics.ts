import { summaryMetricsSchema } from "./domain/conversation-summary.js";
import { contextBreakdownSchema, tokenCountSchema } from "./context/tokens.js";
import { contextPruningSchema } from "./context/context-builder.js";
import { routingMetricsSchema } from "./domain/chat-routing.js";
import { modelUsedSchema } from "./domain/model-resilience.js";
import { getFallbackDiagnostics } from "./domain/llm.js";

export function formatChatFailure(error: unknown): string {
  const message = error instanceof Error ? error.message : "Não foi possível processar a mensagem.";
  return `\nErro: ${message}\n\n` + (getFallbackDiagnostics(error)?.trace ?? [])
    .map(event => "[Trace] " + JSON.stringify(event) + "\n").join("");
}

/** Mostra apenas diagnóstico público validado; nunca serializa contexto ou métricas extras. */
export function formatChatMetrics(metrics: Record<string, unknown>): string {
  const prompt = tokenCountSchema.safeParse(metrics.promptTokens);
  const breakdown = contextBreakdownSchema.safeParse(metrics.contextBreakdown);
  const pruning = contextPruningSchema.safeParse(metrics.contextPruning);
  const history = tokenCountSchema.max(8).safeParse(metrics.historyMessages);
  const memories = tokenCountSchema.max(3).safeParse(metrics.recalledMemories);
  const summary = summaryMetricsSchema.safeParse({ summaryCalls: metrics.summaryCalls, summaryPromptTokens: metrics.summaryPromptTokens, summaryStatus: metrics.summaryStatus });
  const routing = routingMetricsSchema.safeParse({ route: metrics.route, routeReason: metrics.routeReason });
  const modelUsed = modelUsedSchema.safeParse(metrics.modelUsed);
  return "Métricas do turno (contextBreakdown estimado; promptTokens do provedor quando disponível):\n" +
    JSON.stringify({
      ...(routing.success ? routing.data : {}),
      ...(modelUsed.success ? { modelUsed: modelUsed.data } : {}),
      ...(summary.success ? summary.data : {}),
      ...(pruning.success ? { contextPruning: pruning.data } : {}),
      ...(history.success ? { historyMessages: history.data } : {}),
      ...(memories.success ? { recalledMemories: memories.data } : {}),
      promptTokens: prompt.success ? prompt.data : null,
      contextBreakdown: breakdown.success ? breakdown.data : null,
    }, null, 2) + "\n";
}
