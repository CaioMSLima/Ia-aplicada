import type { ApprovalRecord, Decision } from "../domain/approval.js";
export interface ApprovalStore {
  createApproval(record: ApprovalRecord): void;
  findApproval(id: string, digest: string): ApprovalRecord | null;
  decideAndApply(id: string, digest: string, decision: Decision, now: () => string): ApprovalRecord;
}
