import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { requestIdSchema, requestSnapshotSchema, RequestStorageError, type RequestSnapshot } from "../domain/request-observation.js";
import { REQUEST_SCHEMA, REQUEST_V3_SCHEMA } from "./request-schema.js";
import type { RequestStore } from "./request-store.js";
import { requestUsageSchema, type RequestUsage } from "../domain/request-usage.js";
import { statusSourceRowSchema, statusWindowSchema, type StatusWindow } from "../domain/request-status.js";
import { REQUEST_USAGE_SCHEMA, REQUEST_STATUS_INDEX } from "./request-usage-schema.js";

function versionSql(sql: string, version: number): string {
  return version > 1 ? sql.replace(/\b(requests|trace_events|request_usage)\b/g, name => name+"_v"+version).replace(/\brequests_finished_jd\b/g,"requests_v"+version+"_finished_jd") : sql;
}
const V2_SCHEMA = REQUEST_SCHEMA.map(sql=>versionSql(sql,2)
  .replace("schema_version=1","schema_version=2").replace("http_status=200","http_status IN (200,202)"));
const V3_SCHEMA = REQUEST_V3_SCHEMA.map(sql=>versionSql(sql,3));
export class SqliteRequestStore implements RequestStore {
  private readonly db: DatabaseSync;
  private readonly owned: boolean;
  private closed = false;
  constructor(source: string | DatabaseSync = process.env.OPSPILOT_DB ?? "./data/opspilot.db") {
    this.owned = typeof source === "string";
    try {
      if (typeof source === "string") {
        if (!source.trim() || source.includes("\0")) throw new RequestStorageError();
        if (source !== ":memory:") mkdirSync(dirname(source),{recursive:true});
        this.db = new DatabaseSync(source);
      } else this.db = source;
    } catch { throw new RequestStorageError(); }
    try {
      this.db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=1000");
      this.transaction(() => { for (const sql of REQUEST_SCHEMA) this.db.exec(sql); });
      const normalize=(sql:string)=>sql.replace(/\bIF NOT EXISTS\b/gi,"").replace(/\s+/g," ").trim();
      for(const [index,name]of ["requests","trace_events"].entries()){
        const existing=this.db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name=?").get(name);
        if(typeof existing?.sql!=="string"||normalize(existing.sql)!==normalize(REQUEST_SCHEMA[index]))throw new RequestStorageError();
      }
      this.transaction(() => {
        this.db.exec(REQUEST_USAGE_SCHEMA); this.db.exec(REQUEST_STATUS_INDEX);
        for (const sql of V2_SCHEMA) this.db.exec(sql);
        for (const sql of V3_SCHEMA) this.db.exec(sql);
        this.db.exec(versionSql(REQUEST_USAGE_SCHEMA,3)); this.db.exec(versionSql(REQUEST_STATUS_INDEX,3));
        this.db.exec(versionSql(REQUEST_USAGE_SCHEMA,2)); this.db.exec(versionSql(REQUEST_STATUS_INDEX,2));
      });
      for (const [index,name] of ["requests_v2","trace_events_v2"].entries()) {
        const row=this.db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name=?").get(name);
        if(typeof row?.sql!=="string"||normalize(row.sql)!==normalize(V2_SCHEMA[index]))throw new RequestStorageError();
      }
      for (const [index,name] of ["requests_v3","trace_events_v3"].entries()) {
        const row=this.db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name=?").get(name);
        if(typeof row?.sql!=="string"||normalize(row.sql)!==normalize(V3_SCHEMA[index]))throw new RequestStorageError();
      }
      const v3Usage=this.db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='request_usage_v3'").get();
      if(typeof v3Usage?.sql!=="string"||normalize(v3Usage.sql)!==normalize(versionSql(REQUEST_USAGE_SCHEMA,3)))throw new RequestStorageError();
      const v2Usage=this.db.prepare("SELECT sql FROM sqlite_master WHERE type=\'table\' AND name=\'request_usage_v2\'").get();
      if(typeof v2Usage?.sql!=="string"||normalize(v2Usage.sql)!==normalize(versionSql(REQUEST_USAGE_SCHEMA,2)))throw new RequestStorageError();
      const extension=this.db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='request_usage'").get();
      if(typeof extension?.sql!=="string"||normalize(extension.sql)!==normalize(REQUEST_USAGE_SCHEMA))throw new RequestStorageError();
      // Incompatible schemas fail without reset, even on an empty existing table.
      this.db.prepare("SELECT request_id,schema_version,started_at,finished_at,duration_ms,outcome,http_status,http_status_kind,mode,user_id,conversation_id,error_code,metrics_status,metrics_json,payload_policy,metadata_redacted,metadata_redaction_reason,trace_count FROM requests");
      this.db.prepare("SELECT request_id,seq,occurred_at,type,node,payload_json,redacted,redaction_reason FROM trace_events");
    } catch { if (this.owned) this.db.close(); throw new RequestStorageError(); }
  }
  private transaction<T>(operation: () => T, read = false): T {
    if (this.closed) throw new RequestStorageError();
    this.db.exec(read ? "BEGIN DEFERRED" : "BEGIN IMMEDIATE");
    try { const result = operation(); this.db.exec("COMMIT"); return result; }
    catch { try { this.db.exec("ROLLBACK"); } catch { /* never expose SQL/cause */ } throw new RequestStorageError(); }
  }
  private read(id: string): RequestSnapshot | null {
    const rows=this.db.prepare("SELECT * FROM requests WHERE request_id=? UNION ALL SELECT * FROM requests_v2 WHERE request_id=? UNION ALL SELECT * FROM requests_v3 WHERE request_id=?").all(id,id,id);
    if(rows.length>1)throw new RequestStorageError();
    const row=rows[0];
    if (!row) return null;
    const trace = this.db.prepare(versionSql("SELECT seq,occurred_at,type,node,payload_json,redacted,redaction_reason FROM trace_events WHERE request_id=? ORDER BY seq ASC",Number(row.schema_version))).all(id).map(e => ({
      seq:e.seq, occurredAt:e.occurred_at, type:e.type, node:e.node, payload:JSON.parse(String(e.payload_json)), redacted:e.redacted === 1, redactionReason:e.redaction_reason,
    }));
    return requestSnapshotSchema.parse({ request:{ schemaVersion:row.schema_version, requestId:row.request_id, startedAt:row.started_at, finishedAt:row.finished_at,
      durationMs:row.duration_ms, outcome:row.outcome, httpStatus:row.http_status, httpStatusKind:row.http_status_kind, mode:row.mode, userId:row.user_id, conversationId:row.conversation_id,
      errorCode:row.error_code, metricsStatus:row.metrics_status, metrics:JSON.parse(String(row.metrics_json)), payloadPolicy:row.payload_policy,
      metadataRedacted:row.metadata_redacted === 1, metadataRedactionReason:row.metadata_redaction_reason, traceCount:row.trace_count }, trace });
  }
  saveFinal(input: RequestSnapshot, inputUsage?: RequestUsage): void {
    try {
      const snapshot = requestSnapshotSchema.parse(input), r = snapshot.request;
      const usage = inputUsage === undefined ? undefined : requestUsageSchema.parse(inputUsage);
      const prepare=(sql:string)=>this.db.prepare(versionSql(sql,r.schemaVersion));
      this.transaction(() => {
        const existing = this.read(r.requestId);
        if (existing) {
          const row=prepare("SELECT usage_json FROM request_usage WHERE request_id=?").get(r.requestId);
          const previous=row?requestUsageSchema.parse(JSON.parse(String(row.usage_json))):undefined;
          if (!isDeepStrictEqual(existing,snapshot)||!isDeepStrictEqual(previous,usage)) throw new RequestStorageError();
          return;
        }
        prepare(`INSERT INTO requests (request_id,schema_version,started_at,finished_at,duration_ms,outcome,http_status,http_status_kind,mode,user_id,conversation_id,error_code,metrics_status,metrics_json,payload_policy,metadata_redacted,metadata_redaction_reason,trace_count) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
          .run(r.requestId,r.schemaVersion,r.startedAt,r.finishedAt,r.durationMs,r.outcome,r.httpStatus,r.httpStatusKind,r.mode,r.userId,r.conversationId,r.errorCode,r.metricsStatus,JSON.stringify(r.metrics),r.payloadPolicy,Number(r.metadataRedacted),r.metadataRedactionReason,r.traceCount);
        const insert = prepare("INSERT INTO trace_events(request_id,seq,occurred_at,type,node,payload_json,redacted,redaction_reason) VALUES(?,?,?,?,?,?,?,?)");
        for (const e of snapshot.trace) insert.run(r.requestId,e.seq,e.occurredAt,e.type,e.node,JSON.stringify(e.payload),Number(e.redacted),e.redactionReason);
        if(usage)prepare("INSERT INTO request_usage(request_id,usage_json) VALUES(?,?)").run(r.requestId,JSON.stringify(usage));
      });
    } catch { throw new RequestStorageError(); }
  }
  get(id: string): RequestSnapshot | null {
    try { requestIdSchema.parse(id); return this.transaction(() => this.read(id),true); }
    catch { throw new RequestStorageError(); }
  }
  listStatusRows(input:StatusWindow) {
    try {
      const {from,to}=statusWindowSchema.parse(input),lower=Date.parse(from),upper=Date.parse(to);
      const candidatesFrom=new Date(lower-1000).toISOString(),candidatesTo=new Date(upper+1000).toISOString();
      const seenRequests = new Set<unknown>();
      return this.transaction(()=>this.db.prepare([1,2,3].map(version=>versionSql(`SELECT r.request_id,r.finished_at,r.duration_ms,r.outcome,
        json_extract(r.metrics_json,'$.route') AS route,json_extract(r.metrics_json,'$.modelUsed') AS model,
        json_extract(r.metrics_json,'$.promptTokens') AS prompt,json_extract(r.metrics_json,'$.summaryPromptTokens') AS summary,
        u.usage_json FROM requests r LEFT JOIN request_usage u ON u.request_id=r.request_id
        WHERE julianday(r.finished_at) BETWEEN julianday(?) AND julianday(?)`,version)).join(" UNION ALL ")).all(candidatesFrom,candidatesTo,candidatesFrom,candidatesTo,candidatesFrom,candidatesTo)
        .map(row=>{
          if(seenRequests.has(row.request_id))throw new RequestStorageError();
          seenRequests.add(row.request_id);
          return statusSourceRowSchema.parse({finishedAt:row.finished_at,durationMs:row.duration_ms,outcome:row.outcome,
          route:row.route,modelUsed:row.model,promptTokens:row.prompt,summaryPromptTokens:row.summary,
          usage:row.usage_json===null?null:JSON.parse(String(row.usage_json))});})
        .filter(row=>{const t=Date.parse(row.finishedAt);return t>=lower&&t<=upper;}),true);
    }catch{throw new RequestStorageError();}
  }
  close(): void { if (this.closed) return; if (this.owned) this.db.close(); this.closed = true; }
}
