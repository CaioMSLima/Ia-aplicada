import { routerSchema } from "../domain/chat-routing.js";
import { StructuredDecisionModel, type StructuredDecisionPort } from "./structured-decision-model.js";
export type RouteModel = StructuredDecisionPort;
/** Structured routing retains the same measured transport as the team supervisor. */
export class StructuredRouteModel extends StructuredDecisionModel {
  constructor(config: { apiKey: string; model: string }, transport: typeof globalThis.fetch = globalThis.fetch,
    baseURL = "https://openrouter.ai/api/v1") {
    super(config, transport, baseURL, routerSchema, "chat_route");
  }
}
