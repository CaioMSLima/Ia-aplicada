import { ChatConfigurationError } from "../domain/llm.js";
import type { ContextBudgetEnvironment } from "../context/context-budget.js";
import { z } from "zod";
import { modelIdSchema } from "../domain/model-resilience.js";

export interface ChatEnvironment extends ContextBudgetEnvironment { SUMMARIZATION_ENABLED?: string; CHAT_MODE?: string; OPENROUTER_API_KEY?: string; OPENROUTER_MODEL?: string; OPENROUTER_MODEL_FALLBACK?: string }
export type ChatConfig = { mode: "local" } | { mode: "llm"; apiKey: string; model: string; modelFallback?: string };
export function resolveChatConfig(env: ChatEnvironment = process.env): ChatConfig {
  const mode = env.CHAT_MODE ?? "local";
  if (mode === "local") return { mode };
  if (mode !== "llm") throw new ChatConfigurationError("CHAT_MODE");
  const apiKey = z.string().trim().min(1).safeParse(env.OPENROUTER_API_KEY);
  const model = modelIdSchema.safeParse(env.OPENROUTER_MODEL);
  if (!apiKey.success) throw new ChatConfigurationError("OPENROUTER_API_KEY");
  if (!model.success) throw new ChatConfigurationError("OPENROUTER_MODEL");
  const fallback = modelIdSchema.optional().safeParse(env.OPENROUTER_MODEL_FALLBACK);
  if (!fallback.success || fallback.data === model.data) throw new ChatConfigurationError("OPENROUTER_MODEL_FALLBACK");
  return { mode, apiKey: apiKey.data, model: model.data, ...(fallback.data === undefined ? {} : { modelFallback: fallback.data }) };
}
