import { z } from "zod";
import { tokenCountSchema } from "../context/tokens.js";
import { assistantToolMessageSchema, LlmProviderError } from "../domain/llm.js";
import type { ModelClient, ModelFetch, ModelReply, ModelRequest, StructuredModelRequest } from "./model-client.js";
import type { ModelCallOptions } from "./model-client.js";
import { httpModelFailure } from "../domain/model-resilience.js";
import { invalidOutput, transportError, checkProviderPayload } from "./attempt-transport.js";

export const OPENROUTER_ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";
const completionSchema = z.object({
  choices: z.array(z.object({
    finish_reason: z.string(),
    message: z.object({
      role: z.literal("assistant"),
      content: z.string().nullable(),
      tool_calls: z.array(z.unknown()).optional(),
    }),
  })).length(1),
});
export class OpenRouterClient implements ModelClient {
  readonly instrumented = true;
  readonly structuredUsage = true;
  constructor(
    private readonly config: { apiKey: string; model: string },
    private readonly fetchModel: ModelFetch = (url, init) => globalThis.fetch(url, init),
  ) {}
  async complete(request: ModelRequest, { signal, attempt }: ModelCallOptions): Promise<ModelReply> {
    signal.throwIfAborted();
    const body = JSON.stringify({ model: this.config.model, messages: request.messages, tools: request.tools,
      stream: false, tool_choice: "auto", provider: { require_parameters: true } });
    attempt?.send(request.messages, request.tools);
    let response: Response;
    try {
      response = await this.fetchModel(OPENROUTER_ENDPOINT, { method: "POST", redirect: "error", signal,
        headers: { Authorization: "Bearer " + this.config.apiKey, "Content-Type": "application/json" }, body });
    } catch (error) { signal.throwIfAborted(); throw transportError(error); }
    try {
      signal.throwIfAborted();
      if (!response.ok) {
        try { const payload: unknown = await response.json(); attempt?.response(payload); } catch { /* malformed error body has no valid usage */ }
        throw new LlmProviderError(httpModelFailure(response.status));
      }
      const payload = await response.json();
      attempt?.response(payload);
      signal.throwIfAborted();
      checkProviderPayload(payload);
      const { choices: [choice] } = completionSchema.parse(payload);
      const parsedUsage = z.object({ usage: z.object({ prompt_tokens: tokenCountSchema }) }).safeParse(payload);
      const usage = { promptTokens: parsedUsage.success ? parsedUsage.data.usage.prompt_tokens : null };
      const calls = choice.message.tool_calls ?? [];
      if (choice.finish_reason === "stop" && calls.length === 0 && choice.message.content?.trim()) {
        return { kind: "final", content: choice.message.content, usage };
      }
      if (choice.finish_reason === "tool_calls") {
        const message = assistantToolMessageSchema.parse(choice.message);
        if (new Set(message.tool_calls.map(call => call.id)).size !== message.tool_calls.length) throw invalidOutput();
        return { kind: "tools", message, usage };
      }
      throw invalidOutput();
    } catch (error) {
      signal.throwIfAborted();
      if (error instanceof LlmProviderError) throw error;
      throw invalidOutput();
    }
  }
  async completeStructured(request: StructuredModelRequest, options: ModelCallOptions): Promise<unknown> {
    return (await this.completeStructuredDetailed(request, options)).value;
  }
  async completeStructuredDetailed(request: StructuredModelRequest, { signal, usage: accounting }: ModelCallOptions) {
    signal.throwIfAborted();
    if (request.maxOutputTokens !== undefined) z.number().int().min(1).max(512).parse(request.maxOutputTokens);
    const usageAttempt=accounting?.attempt(this.config.model);
    try {
      const response = await this.fetchModel(OPENROUTER_ENDPOINT, {
        method: "POST", redirect: "error", signal,
        headers: { Authorization: "Bearer " + this.config.apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: this.config.model, messages: request.messages, stream: false,
          ...(request.maxOutputTokens === undefined ? {} : { max_tokens: request.maxOutputTokens }),
          response_format: { type: "json_schema", json_schema: { name: request.name, strict: true, schema: request.schema } },
          provider: { require_parameters: true },
        }),
      });
      signal.throwIfAborted();
      if (!response.ok) {
        try { const payload:unknown=await response.json(); usageAttempt?.response(payload); } catch { /* no usable metadata */ }
        throw new LlmProviderError();
      }
      const payload = await response.json();
      usageAttempt?.response(payload);
      signal.throwIfAborted();
      const { choices: [choice] } = completionSchema.parse(payload);
      if (choice.finish_reason !== "stop" || choice.message.tool_calls?.length || !choice.message.content?.trim()) throw new LlmProviderError();
      const parsedUsage = z.object({ usage: z.object({ prompt_tokens: tokenCountSchema }) }).safeParse(payload);
      return { value: JSON.parse(choice.message.content) as unknown,
        usage: { promptTokens: parsedUsage.success ? parsedUsage.data.usage.prompt_tokens : null } };
    } catch { signal.throwIfAborted(); throw new LlmProviderError(); }
    finally { usageAttempt?.close(); }
  }
}
