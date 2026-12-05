import { z } from "zod";
import { LlmProviderError } from "../domain/llm.js";
import { httpModelFailure } from "../domain/model-resilience.js";

export function invalidOutput(): LlmProviderError {
  return new LlmProviderError({ reason: "invalid_output", disposition: "fallback" });
}
/** Called only for errors thrown by fetch itself, never parser or application errors. */
export function transportError(error: unknown): LlmProviderError {
  const code = z.object({ cause: z.object({ code: z.string() }) }).safeParse(error);
  if (error instanceof TypeError || (code.success && ["ECONNRESET", "ETIMEDOUT", "ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED"].includes(code.data.cause.code))) {
    return new LlmProviderError({ reason: "network", disposition: "retry" });
  }
  return new LlmProviderError();
}
export function checkProviderPayload(payload: unknown): void {
  const top = z.object({ error: z.object({ code: z.number().int() }) }).safeParse(payload);
  const partial = z.object({ choices: z.array(z.object({ finish_reason: z.literal("error"), error: z.object({ code: z.number().int() }) })).min(1) }).safeParse(payload);
  const status = top.success ? top.data.error.code : partial.success ? partial.data.choices[0].error.code : undefined;
  if (status !== undefined) throw new LlmProviderError(httpModelFailure(status));
}
