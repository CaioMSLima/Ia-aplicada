import type { AssistantToolMessage } from "../domain/llm.js";

export type ModelMessage =
  | { role: "system" | "user" | "assistant"; content: string }
  | AssistantToolMessage
  | { role: "tool"; tool_call_id: string; content: string };
export interface FunctionToolDefinition {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
}
export interface ModelRequest { messages: ModelMessage[]; tools: FunctionToolDefinition[] }
export interface StructuredModelRequest { messages: ModelMessage[]; name: string; schema: Record<string, unknown>; maxOutputTokens?: number }
export interface ModelUsage { promptTokens: number | null; completionTokens?: number | null; totalTokens?: number | null; costUsd?: string | null }
export interface AttemptObserver {
  send(messages: readonly unknown[], tools: readonly unknown[], structuredDefinition?: unknown): void;
  response(payload: unknown): void;
}
export interface ModelCallOptions { signal: AbortSignal; attempt?: AttemptObserver; usage?: import('../service/request-usage-ledger.js').UsageAccounting }
export type ModelReply = ({ kind: "final"; content: string } | { kind: "tools"; message: AssistantToolMessage }) & { usage?: ModelUsage };
export interface ModelClient {
  readonly instrumented?: boolean;
  readonly structuredUsage?: boolean;
  complete(request: ModelRequest, options: ModelCallOptions): Promise<ModelReply>;
  completeStructuredDetailed?(request: StructuredModelRequest, options: ModelCallOptions): Promise<{ value: unknown; usage: ModelUsage }>;
  completeStructured?(request: StructuredModelRequest, options: ModelCallOptions): Promise<unknown>;
}
export type ModelFetch = (url: string, init: RequestInit) => Promise<Response>;
