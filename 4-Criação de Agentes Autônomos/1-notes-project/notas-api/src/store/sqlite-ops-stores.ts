import { encodeSeverity, decodeSeverityRow, mapApprovalSeverities, storedSeverityJsonSchema } from "./severity-codec.js";
import { jsonChecks } from "./request-schema.js";
import { approvalRecordSchema, requireDecision, ApprovalError, type ApprovalRecord, type Decision } from "../domain/approval.js";
import type { ApprovalStore } from "./approval-store.js";
import { OPS_SCHEMA } from "./ops-schema.js";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync, type StatementSync } from "node:sqlite";
import { z } from "zod";
import {
  incidentFilterSchema, incidentSchema, openIncidentSchema,
  IncidentNotFoundError, OpsStorageError,
} from "../domain/incident.js";
import { validate } from "../domain/validate.js";
import type { OpsStore, Incident, IncidentFilter, OpenIncidentInput } from "./ops-store.js";
import { mercadinhoSeed } from "../domain/mercadinho.js";
import { serviceSchema, alertSchema, runbookSchema, alertFilterSchema, serviceIdSchema,
  opsSeedSchema, ServiceNotFoundError, type OpsSeed, type AlertFilter } from "../domain/ops.js";

export class SqliteOpsStore implements OpsStore, ApprovalStore {
  readonly #db: DatabaseSync;
  readonly #all: StatementSync;
  readonly #filtered: StatementSync;
  readonly #byId: StatementSync;
  readonly #insert: StatementSync;
  readonly #resolve: StatementSync;
  #closed = false;

  constructor(path = process.env.OPSPILOT_DB ?? "./data/opspilot.db", approvals = false) {
    validate(z.string().refine(value => value.trim().length > 0 && !value.includes("\0")), path);
    try {
      if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
      this.#db = new DatabaseSync(path);
    } catch (error) {
      throw new OpsStorageError(error);
    }
    try {
      this.#db.prepare("PRAGMA foreign_keys = ON").run();
      for (const statement of OPS_SCHEMA) this.#db.prepare(statement).run();
      this.#db.exec("PRAGMA busy_timeout=3000");
      if (approvals) this.#db.exec(APPROVAL_SCHEMA);
      this.#all = this.#db.prepare("SELECT * FROM incidents ORDER BY created_at, id");
      this.#filtered = this.#db.prepare("SELECT * FROM incidents WHERE status = ? ORDER BY created_at, id");
      this.#byId = this.#db.prepare("SELECT * FROM incidents WHERE id = ?");
      this.#insert = this.#db.prepare("INSERT INTO incidents (id, title, service_id, severity, status, created_at) VALUES (?, ?, ?, ?, 'open', ?)");
      this.#resolve = this.#db.prepare("UPDATE incidents SET status = 'resolved', resolved_at = ?, summary = ? WHERE id = ? AND status <> 'resolved'");
      this.seed();
    } catch (error) {
      this.#db.close();
      throw new OpsStorageError(error);
    }
  }

  private read<T>(operation: () => T): T {
    try { return operation(); }
    catch (error) {
      if (error instanceof IncidentNotFoundError || error instanceof ServiceNotFoundError || error instanceof OpsStorageError) throw error;
      throw new OpsStorageError(error);
    }
  }

  seed(data: OpsSeed = mercadinhoSeed()): void {
    const value = validate(opsSeedSchema, data);
    this.read(() => {
      const service = this.#db.prepare("INSERT INTO service (id, name, tier, status) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO NOTHING");
      const alert = this.#db.prepare("INSERT INTO alerts (id, service_id, title, severity, status, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING");
      const runbook = this.#db.prepare("INSERT INTO runbook (service_id, title, content) VALUES (?, ?, ?) ON CONFLICT(service_id) DO NOTHING");
      this.#db.prepare("BEGIN IMMEDIATE").run();
      try {
        for (const row of value.services) service.run(row.id, row.name, row.tier, row.status);
        for (const row of value.alerts) alert.run(row.id, row.service_id, row.title, encodeSeverity(row.severity), row.status, row.created_at);
        for (const row of value.runbooks) runbook.run(row.service_id, row.title, row.content);
        this.#db.prepare("COMMIT").run();
      } catch (error) {
        this.#db.prepare("ROLLBACK").run();
        throw error;
      }
    });
  }

  listServices() {
    return this.read(() => this.#db.prepare("SELECT * FROM service ORDER BY id").all().map(row => serviceSchema.parse(row)));
  }

  listAlerts(filter: AlertFilter = "firing") {
    const value = validate(alertFilterSchema, filter);
    return this.read(() => (value === "all"
      ? this.#db.prepare("SELECT * FROM alerts ORDER BY created_at, id").all()
      : this.#db.prepare("SELECT * FROM alerts WHERE status = ? ORDER BY created_at, id").all(value))
      .map(row => alertSchema.parse(decodeSeverityRow(row))));
  }

  private requireService(id: string): void {
    if (!this.#db.prepare("SELECT id FROM service WHERE id = ?").get(id)) throw new ServiceNotFoundError(id);
  }

  getRunbook(service: string) {
    const id = validate(serviceIdSchema, service);
    return this.read(() => {
      this.requireService(id);
      const row = this.#db.prepare("SELECT * FROM runbook WHERE service_id = ?").get(id);
      return row ? runbookSchema.parse(row) : null;
    });
  }

  listIncidents(filter: IncidentFilter = "open"): Incident[] {
    const value = validate(incidentFilterSchema, filter);
    return this.read(() => (value === "all" ? this.#all.all() : this.#filtered.all(value))
      .map(row => incidentSchema.parse(decodeSeverityRow(row))));
  }

  openIncident(input: OpenIncidentInput): Incident {
    const value = validate(openIncidentSchema, input);
    return this.read(() => {
      this.requireService(value.service_id);
      const id = randomUUID();
      this.#insert.run(id, value.title, value.service_id, encodeSeverity(value.severity), new Date().toISOString());
      return incidentSchema.parse(decodeSeverityRow(this.#byId.get(id)!));
    });
  }

  resolveIncident(id: string, summary: string | null = null): Incident {
    validate(z.string().min(1), id);
    validate(z.string().nullable(), summary);
    return this.read(() => {
      this.#resolve.run(new Date().toISOString(), summary, id);
      const row = this.#byId.get(id);
      if (!row) throw new IncidentNotFoundError(id);
      return incidentSchema.parse(decodeSeverityRow(row));
    });
  }


  createApproval(input: ApprovalRecord): void {
    try {
      const r = approvalRecordSchema.parse(input);
      // Verify target before issuing a capability; no business mutation occurs here.
      if (r.command.tool === "open_incident") this.requireService(r.command.args.service_id);
      else if (!this.#byId.get(r.command.args.id)) throw new IncidentNotFoundError(r.command.args.id);
      this.#db.prepare("INSERT INTO approvals(id,source_request_id,capability_hash,record_json) VALUES(?,?,?,?)")
        .run(r.id,r.sourceRequestId,r.capabilityHash,JSON.stringify(mapApprovalSeverities(r,"encode")));
    } catch(error) {
      if(error instanceof IncidentNotFoundError || error instanceof ServiceNotFoundError) throw error;
      throw new ApprovalError("APPROVAL_STORAGE_ERROR",500,"Não foi possível salvar a proposta.");
    }
  }
  findApproval(id: string, digest: string): ApprovalRecord | null {
    try {
      const row=this.#db.prepare("SELECT record_json FROM approvals WHERE id=? AND capability_hash=?").get(id,digest);
      return row ? approvalRecordSchema.parse(mapApprovalSeverities(JSON.parse(String(row.record_json)),"decode")) : null;
    } catch { throw new ApprovalError("APPROVAL_STORAGE_ERROR",500,"Não foi possível consultar a proposta."); }
  }
  decideAndApply(id: string, digest: string, decision: Decision, now: () => string): ApprovalRecord {
    try {
      this.#db.exec("BEGIN IMMEDIATE");
      try {
        const at=now(),r=requireDecision(this.findApproval(id,digest),decision,at);
        if(r.decision!==null) { this.#db.exec("COMMIT"); return r; }
        r.decision=decision; r.decidedAt=at;
        if(decision==="approve") {
          this.#db.exec("SAVEPOINT mutation_effect");
          try {
            const c=r.command;
            const result=c.tool==="open_incident" ? this.openIncident(c.args) : this.resolveIncident(c.args.id,c.args.summary);
            r.execution={status:"succeeded",result,errorCode:null};
            this.#db.exec("RELEASE mutation_effect");
          } catch(error) {
            this.#db.exec("ROLLBACK TO mutation_effect"); this.#db.exec("RELEASE mutation_effect");
            if (!(error instanceof IncidentNotFoundError || error instanceof ServiceNotFoundError)) throw error;
            r.execution={status:"failed",result:null,errorCode:error.code};
          }
        }
        const saved=approvalRecordSchema.parse(r);
        this.#db.prepare("UPDATE approvals SET record_json=? WHERE id=?").run(JSON.stringify(mapApprovalSeverities(saved,"encode")),id);
        this.#db.exec("COMMIT");
        return saved;
      } catch(error) { this.#db.exec("ROLLBACK"); throw error; }
    } catch(error) {
      if(error instanceof ApprovalError) throw error;
      throw new ApprovalError("APPROVAL_STORAGE_ERROR",500,"Não foi possível registrar a decisão.");
    }
  }

  close(): void {
    if (!this.#closed) {
      this.read(() => this.#db.close());
      this.#closed = true;
    }
  }
}

function expandUnions(value: unknown): unknown {
  if(Array.isArray(value))return value.map(expandUnions);
  if(value&&typeof value==="object")return Object.fromEntries(Object.entries(value).map(([key,child])=>[key==="oneOf"?"anyOf":key,expandUnions(child)]));
  return value;
}
export const APPROVAL_SCHEMA = `CREATE TABLE IF NOT EXISTS approvals (
  id TEXT PRIMARY KEY NOT NULL,
  source_request_id TEXT UNIQUE NOT NULL,
  capability_hash TEXT NOT NULL CHECK(length(capability_hash)=64),
  record_json TEXT NOT NULL CHECK(json_valid(record_json) AND length(CAST(record_json AS BLOB))<=65536 AND ${jsonChecks(expandUnions(storedSeverityJsonSchema(z.toJSONSchema(approvalRecordSchema,{unrepresentable:"any"}))) as Record<string,unknown>,"record_json")}),
  CHECK(json_extract(record_json,'$.id')=id),
  CHECK(json_extract(record_json,'$.sourceRequestId')=source_request_id),
  CHECK(json_extract(record_json,'$.capabilityHash')=capability_hash),
  CHECK(json_extract(record_json,'$.command.tool') IN ('open_incident','resolve_incident')),
  CHECK(json_extract(record_json,'$.execution.status') IN ('not_started','succeeded','failed')),
  CHECK(json_extract(record_json,'$.decision') IS NULL OR json_extract(record_json,'$.decision') IN ('approve','deny')),
  CHECK(json_extract(record_json,'$.expiresAt')>json_extract(record_json,'$.createdAt')),
  CHECK(coalesce(
    (json_extract(record_json,'$.decision') IS NULL AND json_extract(record_json,'$.decidedAt') IS NULL
      AND json_extract(record_json,'$.execution.status')='not_started'
      AND json_extract(record_json,'$.execution.result') IS NULL AND json_extract(record_json,'$.execution.errorCode') IS NULL)
    OR (json_extract(record_json,'$.decision') IN ('approve','deny')
      AND json_extract(record_json,'$.decidedAt')>=json_extract(record_json,'$.createdAt')
      AND json_extract(record_json,'$.decidedAt')<json_extract(record_json,'$.expiresAt')
      AND ((json_extract(record_json,'$.decision')='deny' AND json_extract(record_json,'$.execution.status')='not_started'
        AND json_extract(record_json,'$.execution.result') IS NULL AND json_extract(record_json,'$.execution.errorCode') IS NULL)
      OR (json_extract(record_json,'$.decision')='approve' AND
        ((json_extract(record_json,'$.execution.status')='succeeded' AND json_extract(record_json,'$.execution.result') IS NOT NULL AND json_extract(record_json,'$.execution.errorCode') IS NULL)
        OR (json_extract(record_json,'$.execution.status')='failed' AND json_extract(record_json,'$.execution.result') IS NULL AND json_extract(record_json,'$.execution.errorCode') IS NOT NULL))))),0))
) STRICT`;
