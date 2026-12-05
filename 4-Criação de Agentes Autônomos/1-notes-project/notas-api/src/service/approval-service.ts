import { randomBytes, randomUUID, createHash } from "node:crypto";
import { z } from "zod";
import { approvalCommandSchema, approvalRecordSchema, publicApproval, decisionSchema, ApprovalError, type ApprovalCommand } from "../domain/approval.js";
import type { ApprovalStore } from "../store/approval-store.js";
import { validate } from "../domain/validate.js";

export const approvalDigest = (token: string) => createHash("sha256").update(token).digest("hex");
export class ApprovalService {
  constructor(private readonly store: ApprovalStore, private readonly now = () => new Date().toISOString()) {}
  propose(command: ApprovalCommand, context: { requestId: string; conversationId: string; userId: string }) {
    const token = randomBytes(32).toString("base64url");
    const createdAt = this.now();
    const record = approvalRecordSchema.parse({
      id: randomUUID(), sourceRequestId: context.requestId, conversationId: context.conversationId, userId: context.userId,
      command: approvalCommandSchema.parse(command), capabilityHash: approvalDigest(token),
      createdAt, expiresAt: new Date(Date.parse(createdAt) + 900_000).toISOString(),
      decision: null, decidedAt: null, execution: { status: "not_started", result: null, errorCode: null },
    });
    this.store.createApproval(record);
    return { approval: publicApproval(record, createdAt), approvalToken: token };
  }
  find(id: unknown, token: string) {
    const record = this.store.findApproval(validate(z.uuid(), id), approvalDigest(token));
    if (!record) throw new ApprovalError("APPROVAL_NOT_FOUND", 404, "Proposta não encontrada.");
    return { approval: publicApproval(record, this.now()) };
  }
  decide(id: unknown, token: string, input: unknown) {
    const { decision } = validate(decisionSchema, input);
    const record = this.store.decideAndApply(validate(z.uuid(), id), approvalDigest(token), decision, this.now);
    return { approval: publicApproval(record, this.now()) };
  }
}
