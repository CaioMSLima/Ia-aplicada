import assert from "node:assert/strict";
import type { ExecutionClock } from "../service/chat-execution.js";
import type { ModelAdapterFactory } from "./model.js";
import { OpenRouterClient } from "./openrouter-client.js";
import { StructuredRouteModel } from "./route-model.js";
import type { ModelMessage } from "./model-client.js";

export interface Wire { model: string; messages: ModelMessage[]; tools?: unknown[]; response_format?: unknown }
export function completion(content: unknown = "ok", model: unknown = "effective", tokens: unknown = 5) {
  return Response.json({ id: "gen-fixture", object: "chat.completion", created: 1, model,
    choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content } }],
    ...(tokens === null ? {} : { usage: { prompt_tokens: tokens, completion_tokens: 1, total_tokens: 6 } }) });
}
export function adapters(handler: (wire: Wire) => Response | Promise<Response>): ModelAdapterFactory {
  const transport: typeof fetch = async (_url, init) => handler(JSON.parse(String(init?.body)) as Wire);
  return model => ({ client: new OpenRouterClient({ apiKey: "fake", model }, (url, init) => transport(url, init)),
    routeModel: new StructuredRouteModel({ apiKey: "fake", model }, transport) });
}

export class ManualClock implements ExecutionClock {
  time = 0;
  readonly timers = new Map<() => void, number>();
  now() { return this.time; }
  schedule(callback: () => void, delay: number) { this.timers.set(callback, this.time + delay); return () => { this.timers.delete(callback); }; }
  advance(ms: number) {
    this.time += ms;
    for (const [callback, due] of this.timers) if (due <= this.time) { this.timers.delete(callback); callback(); }
  }
}
export async function flushUntil(predicate: () => boolean) {
  for (let i = 0; i < 100 && !predicate(); i++) await new Promise<void>(resolve => setImmediate(resolve));
  assert.ok(predicate(), "operation did not reach expected state");
}
