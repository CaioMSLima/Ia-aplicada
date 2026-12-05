import { nextSchema } from "../domain/team.js";
import { StructuredDecisionModel, type StructuredDecisionPort } from "../llm/structured-decision-model.js";
export type SupervisorModel = StructuredDecisionPort;
export class StructuredSupervisorModel extends StructuredDecisionModel {
  constructor(config: { apiKey: string; model: string }, transport: typeof globalThis.fetch = globalThis.fetch,
    baseURL = "https://openrouter.ai/api/v1") {
    super(config, transport, baseURL, nextSchema, "team_supervisor");
  }
}
