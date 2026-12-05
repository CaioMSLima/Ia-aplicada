import { z } from "zod";
import { ContextBuildError } from "./context.js";

export const MAX_TEAM_HANDOFFS = 8;
export const teamRoleSchema = z.enum(["analista", "planejador", "executor"]);
export type TeamRole = z.infer<typeof teamRoleSchema>;
export const nextSchema = z.strictObject({
  next: z.enum(["analista", "planejador", "executor", "done"]),
  brief: z.string().trim().min(1).max(4000).describe("Instrução de trabalho para o próximo papel ou resumo final se done"),
}).refine(value => value.next === "done" || value.brief.length <= 1000);
export type SupervisorDecision = z.infer<typeof nextSchema>;
export const handoffEventSchema = z.strictObject({
  type: z.literal("handoff"), node: z.literal("supervisor"), from: z.literal("supervisor"),
  to: teamRoleSchema, brief: z.string().trim().min(1).max(1000),
});

const note = z.string().trim().min(1).max(2000);
const observation = z.strictObject({
  callId: z.string().min(1), role: z.enum(["analista", "executor"]), tool: z.string().min(1),
  status: z.enum(["success", "rejected", "error"]), value: z.unknown(),
});
export const blackboardSchema = z.strictObject({
  objective: z.string().trim().min(1).max(2000),
  evidence: z.array(observation).max(24),
  plan: z.string().trim().min(1).max(4000).nullable(),
  results: z.array(observation).max(20),
  pending: z.array(note).max(16),
  contributions: z.array(z.strictObject({ role: teamRoleSchema, content: note })).max(8),
});
export type Blackboard = z.infer<typeof blackboardSchema>;
export type BlackboardObservation = z.infer<typeof observation>;
export function validateBlackboard(input: unknown): Blackboard {
  const parsed = blackboardSchema.safeParse(input);
  if (!parsed.success || new TextEncoder().encode(JSON.stringify(parsed.data)).length > 24 * 1024) throw new ContextBuildError();
  return parsed.data;
}
export function emptyBlackboard(objective: string): Blackboard {
  return validateBlackboard({ objective, evidence: [], plan: null, results: [], pending: [], contributions: [] });
}
