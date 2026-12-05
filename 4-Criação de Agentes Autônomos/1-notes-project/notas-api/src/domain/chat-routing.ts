import { z } from "zod";

export const STRATEGY_IDS = ["react", "planExecute", "reflect"] as const;
export const SELECTABLE_STRATEGY_IDS = [...STRATEGY_IDS, "team"] as const;
export const strategyIdSchema = z.enum(SELECTABLE_STRATEGY_IDS);
export type StrategyId = z.infer<typeof strategyIdSchema>;
export const NODE_IDS = ["contexto", "roteador", "react", "planExecute", "executarPlano", "reflect", "revisar", "ferramentas", "resposta", "local", "team", "supervisor", "analista", "planejador", "executor"] as const;
export const nodeIdSchema = z.enum(NODE_IDS);
export type NodeId = z.infer<typeof nodeIdSchema>;
export const routerSchema = z.strictObject({
  route: z.enum(STRATEGY_IDS),
  reason: z.string().trim().min(1).max(240).describe("Uma frase justificando a escolha, sem dados privados.").optional(),
});
export type RouteDecision = z.infer<typeof routerSchema>;
export const ROUTE_REASONS: Readonly<Record<StrategyId, string>> = Object.freeze({
  team: "Coordenação explícita entre análise, planejamento e execução.",
  react: "Consulta ou operação direta com ferramentas.",
  planExecute: "Pedido com múltiplas etapas ou dependências que exige planejamento.",
  reflect: "Pedido de análise, explicação ou revisão que exige conferir a resposta.",
});
export const OVERRIDE_REASON = "Estratégia escolhida explicitamente pelo cliente.";
export const routingMetricsSchema = z.strictObject({
  route: strategyIdSchema,
  routeReason: z.string(),
}).refine(value => value.routeReason === ROUTE_REASONS[value.route] || value.routeReason === OVERRIDE_REASON);
export class ChatStrategyUnavailableError extends Error {
  readonly code = "CHAT_STRATEGY_UNAVAILABLE";
  constructor() { super("A seleção de estratégia exige o grafo no modo LLM."); this.name = "ChatStrategyUnavailableError"; }
}
