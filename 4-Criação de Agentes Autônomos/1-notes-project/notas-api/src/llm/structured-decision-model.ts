import { ChatOpenAI } from "@langchain/openai";
import { AIMessage } from "@langchain/core/messages";
import { OutputParserException } from "@langchain/core/output_parsers";
import { z } from "zod";
import { LlmProviderError } from "../domain/llm.js";
import { tokenCountSchema, type ContextMeter, type SourcedMessage } from "../context/tokens.js";
import type { BaseMessage } from "../context/context-builder.js";
import type { AttemptObserver } from "./model-client.js";
import { httpModelFailure } from "../domain/model-resilience.js";
import { invalidOutput, transportError, checkProviderPayload } from "./attempt-transport.js";

export interface StructuredDecisionPort {
  readonly instrumented?: boolean;
  decide(messages: readonly SourcedMessage<BaseMessage>[], options: { signal: AbortSignal; meter: ContextMeter; attempt?: AttemptObserver }): Promise<{
    decision: unknown; promptTokens: number | null;
  }>;
}
const wireSchema = z.object({
  messages: z.array(z.object({ role: z.string(), content: z.string() })),
  response_format: z.object({ type: z.literal("json_schema"), json_schema: z.object({ schema: z.unknown() }).passthrough() }).passthrough(),
});
/** Uma instância de modelo por decisão mantém transporte/medição isolados entre turnos. */
export class StructuredDecisionModel implements StructuredDecisionPort {
  readonly instrumented = true;
  constructor(private readonly config: { apiKey: string; model: string },
    private readonly transport: typeof globalThis.fetch = globalThis.fetch,
    private readonly baseURL = "https://openrouter.ai/api/v1",
    private readonly schema: z.ZodType, private readonly name: string) {}

  async decide(messages: readonly SourcedMessage<BaseMessage>[], { signal, meter, attempt }: { signal: AbortSignal; meter: ContextMeter; attempt?: AttemptObserver }) {
    signal.throwIfAborted();
    let requests = 0;
    let transportFailure: unknown;
    let received = false;
    const fetchMeasured: typeof globalThis.fetch = async (url, init) => {
      signal.throwIfAborted();
      if (++requests !== 1 || typeof init?.body !== "string") throw new LlmProviderError();
      const wire = wireSchema.parse(JSON.parse(init.body));
      if (wire.messages.length !== messages.length || wire.messages.some((message, i) =>
        message.role !== messages[i].message.role || message.content !== messages[i].message.content)) throw new LlmProviderError();
      try {
        if (attempt) attempt.send(wire.messages, [], wire.response_format);
        else {
          meter.recordInput(wire.messages.map((message, i) => ({ message, source: messages[i].source })), []);
          meter.recordStructuredDefinition(wire.response_format);
        }
        let response: Response;
        try { response = await this.transport(url, { ...init, signal, redirect: "error" }); }
        catch (error) { signal.throwIfAborted(); throw transportError(error); }
        if (!response.ok) {
          try { const payload: unknown = await response.json(); attempt?.response(payload); } catch { /* no usable metadata */ }
          throw new LlmProviderError(httpModelFailure(response.status));
        }
        let payload: unknown;
        try { payload = await response.clone().json(); } catch { throw invalidOutput(); }
        attempt?.response(payload);
        received = true;
        checkProviderPayload(payload);
        return response;
      } catch (error) { transportFailure = error; throw error; }
    };
    const model = new ChatOpenAI({
      apiKey: this.config.apiKey, model: this.config.model, maxRetries: 0, useResponsesApi: false,
      modelKwargs: { provider: { require_parameters: true } },
      configuration: { baseURL: this.baseURL, fetch: fetchMeasured, maxRetries: 0 },
    });
    try {
      const response = await model.withStructuredOutput(this.schema, {
        name: this.name, method: "jsonSchema", strict: true, includeRaw: true,
      }).invoke(messages.map(({ message }) => ({ ...message })), { signal });
      signal.throwIfAborted();
      if (!AIMessage.isInstance(response.raw) || response.raw.tool_calls?.length) throw invalidOutput();
      const parsed = this.schema.safeParse(response.parsed);
      if (!parsed.success) throw invalidOutput();
      const decision = parsed.data;
      const tokens = tokenCountSchema.safeParse(response.raw.usage_metadata?.input_tokens);
      return { decision, promptTokens: tokens.success ? tokens.data : null };
    } catch (error) {
      signal.throwIfAborted();
      if (transportFailure) throw transportFailure;
      if (error instanceof LlmProviderError) throw error;
      if (received && (error instanceof z.core.$ZodError || error instanceof SyntaxError || error instanceof OutputParserException)) throw invalidOutput();
      throw new LlmProviderError();
    }
  }
}
