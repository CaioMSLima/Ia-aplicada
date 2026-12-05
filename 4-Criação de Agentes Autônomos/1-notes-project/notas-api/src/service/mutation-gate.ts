import { AsyncLocalStorage } from "node:async_hooks";
import { authorizeMutation, permitsMutation } from "../agents/mutation-policy.js";
import { approvalCommandSchema } from "../domain/approval.js";
import { ValidationError } from "../domain/errors.js";
import type { ApprovalService } from "./approval-service.js";

interface MutationContext {
  message: string; services: string[]; signal: AbortSignal;
  propose: (command: ReturnType<typeof approvalCommandSchema.parse>) => ReturnType<ApprovalService["propose"]>;
}
const contexts = new AsyncLocalStorage<MutationContext>();
export class ApprovalRequired extends Error {
  constructor(readonly proposal: ReturnType<ApprovalService["propose"]>) { super("Ação aguardando aprovação."); this.name = "ApprovalRequired"; }
}
export function withMutationGate<T>(context: MutationContext, operation: () => T): T { return contexts.run(context, operation); }
export function guardMutation(tool: "open_incident" | "resolve_incident", args: unknown): void {
  const context = contexts.getStore();
  if (!context) return;
  context.signal.throwIfAborted();
  const command = approvalCommandSchema.parse({ tool, args });
  if (!permitsMutation(authorizeMutation(context.message, context.services), tool, command.args))
    throw new ValidationError([{ field: "message", message: "A mutação exige uma ordem explícita e compatível na mensagem atual." }]);
  throw new ApprovalRequired(context.propose(command));
}
