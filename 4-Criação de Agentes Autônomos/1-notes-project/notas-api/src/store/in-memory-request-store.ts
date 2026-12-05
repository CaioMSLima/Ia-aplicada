import { isDeepStrictEqual } from "node:util";
import { requestSnapshotSchema, RequestStorageError, type RequestSnapshot } from "../domain/request-observation.js";
import { requestUsageSchema, type RequestUsage } from "../domain/request-usage.js";
import { statusRow, statusWindowSchema, type StatusWindow } from "../domain/request-status.js";
import type { RequestStore } from "./request-store.js";
export class InMemoryRequestStore implements RequestStore {
  private readonly rows = new Map<string, RequestSnapshot>();
  private readonly usage = new Map<string, RequestUsage>();
  private closed = false;
  saveFinal(input: RequestSnapshot, inputUsage?: RequestUsage): void {
    try {
      if(this.closed)throw new RequestStorageError();
      const value = requestSnapshotSchema.parse(input), previous = this.rows.get(value.request.requestId);
      const usage = inputUsage === undefined ? undefined : requestUsageSchema.parse(inputUsage);
      if (previous && (!isDeepStrictEqual(previous,value) || !isDeepStrictEqual(this.usage.get(value.request.requestId),usage))) throw new RequestStorageError();
      this.rows.set(value.request.requestId,structuredClone(value));
      if(usage)this.usage.set(value.request.requestId,structuredClone(usage));
    } catch { throw new RequestStorageError(); }
  }
  get(id: string): RequestSnapshot | null {
    if(this.closed)throw new RequestStorageError();
    return structuredClone(this.rows.get(id) ?? null);
  }
  listStatusRows(input:StatusWindow) {
    try {
      if(this.closed)throw new RequestStorageError();
      const {from,to}=statusWindowSchema.parse(input), lower=Date.parse(from), upper=Date.parse(to);
      return [...this.rows.values()].filter(v=>{const t=Date.parse(v.request.finishedAt);return t>=lower&&t<=upper;})
        .map(v=>statusRow(v.request,this.usage.get(v.request.requestId)));
    } catch {throw new RequestStorageError();}
  }
  close(): void { this.closed=true; }
}
