import type { RequestSnapshot } from "../domain/request-observation.js";
import type { RequestUsage } from "../domain/request-usage.js";
import type { StatusSourceRow, StatusWindow } from "../domain/request-status.js";
export interface RequestStore {
  saveFinal(snapshot: RequestSnapshot, usage?: RequestUsage): void;
  get(requestId: string): RequestSnapshot | null;
  listStatusRows(window: StatusWindow): readonly StatusSourceRow[];
  close(): void;
}
