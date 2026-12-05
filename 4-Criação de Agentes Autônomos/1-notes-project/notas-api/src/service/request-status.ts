import { RequestStorageError } from "../domain/request-observation.js";
import { aggregateStatus, statusQuerySchema } from "../domain/request-status.js";
import type { RequestStore } from "../store/request-store.js";
export class RequestStatusService {
  constructor(private readonly store:RequestStore, private readonly now:()=>Date=()=>new Date()) {}
  query(input:unknown = {}) {
    const {since} = statusQuerySchema.parse(input);
    const generatedAt = this.now().toISOString();
    const from = new Date(Date.parse(generatedAt)-since*3_600_000).toISOString();
    let rows;
    try { rows = this.store.listStatusRows({from,to:generatedAt}); } catch { throw new RequestStorageError(); }
    return aggregateStatus(rows,since,generatedAt);
  }
}
