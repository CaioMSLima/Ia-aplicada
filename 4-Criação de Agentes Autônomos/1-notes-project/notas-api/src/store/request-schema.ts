import { z } from "zod";
import { LEGACY_REQUEST_SCHEMA } from "./request-legacy-schema.js";
import { REQUEST_ERROR_CODES, requestMetricsSchema, tracePayloadSchemas } from "../domain/request-observation.js";

const quoted = (s: string) => "'" + s.replaceAll("'", "''") + "'";
const list = (values: readonly string[]) => values.map(quoted).join(",");
/** Only static schemas produce SQL; request values always use bound parameters. */
export function jsonChecks(schema: Record<string, unknown>, column: string, path = "$"): string {
  const at = `json_type(${column},${quoted(path)})`, value = `json_extract(${column},${quoted(path)})`;
  if (schema.anyOf) return "(" + (schema.anyOf as Record<string,unknown>[]).map(s => jsonChecks(s,column,path)).join(" OR ") + ")";
  if (Array.isArray(schema.type)) return "(" + schema.type.map(type => jsonChecks({...schema,type},column,path)).join(" OR ") + ")";
  const conditions: string[] = [];
  if (schema.type === "null") return `${at} IS 'null'`;
  if (schema.type === "object") {
    conditions.push(`${at} IS 'object'`);
    for (const [key,child] of Object.entries(schema.properties as Record<string,Record<string,unknown>> ?? {})) conditions.push(jsonChecks(child,column,path+"."+key));
  } else if (schema.type === "boolean") conditions.push(`${at} IN ('true','false')`);
  else if (schema.type === "integer") conditions.push(`${at} IS 'integer'`);
  else if (schema.type === "number") conditions.push(`${at} IN ('integer','real')`);
  else if (schema.type === "string") conditions.push(`${at} IS 'text'`);
  if (schema.enum) conditions.push(`${value} IN (${(schema.enum as string[]).map(quoted).join(",")})`);
  if (schema.const !== undefined) conditions.push(`${value} = ${typeof schema.const === "string" ? quoted(schema.const) : Number(schema.const)}`);
  if (typeof schema.minimum === "number") conditions.push(`${value} >= ${schema.minimum}`);
  if (typeof schema.maximum === "number") conditions.push(`${value} <= ${schema.maximum}`);
  if (typeof schema.maxLength === "number") conditions.push(`length(${value}) <= ${schema.maxLength}`);
  return "coalesce(("+(conditions.join(" AND ") || "1")+"),0)";
}
const jsonSchema = (s: z.ZodType) => z.toJSONSchema(s,{ unrepresentable:"any" }) as Record<string,unknown>;
const metrics = jsonChecks(jsonSchema(requestMetricsSchema),"metrics_json");
const payloadChecks = Object.entries(tracePayloadSchemas).map(([type,schema]) => `(type=${quoted(type)} AND ${jsonChecks(jsonSchema(schema),"payload_json")})`).join(" OR ");

export const REQUEST_SCHEMA = LEGACY_REQUEST_SCHEMA;
export const REQUEST_V3_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS requests (
    request_id TEXT PRIMARY KEY NOT NULL CHECK(length(request_id)=36 AND request_id=lower(request_id)),
    schema_version INTEGER NOT NULL CHECK(schema_version=3),
    started_at TEXT NOT NULL, finished_at TEXT NOT NULL CHECK(finished_at>=started_at),
    duration_ms REAL NOT NULL CHECK(duration_ms>=0 AND duration_ms<=9007199254740991),
    outcome TEXT NOT NULL CHECK(outcome IN ('succeeded','failed','cancelled')),
    http_status INTEGER, http_status_kind TEXT NOT NULL CHECK(http_status_kind IN ('prepared','not_applicable')),
    mode TEXT CHECK(mode IS NULL OR mode IN ('local','llm')), user_id TEXT CHECK(user_id IS NULL OR (length(user_id) BETWEEN 1 AND 128 AND instr(user_id,char(0))=0)), conversation_id TEXT,
    error_code TEXT CHECK(error_code IS NULL OR error_code IN (${list(REQUEST_ERROR_CODES)})),
    metrics_status TEXT NOT NULL CHECK(metrics_status IN ('not_started','partial','complete')),
    metrics_json TEXT NOT NULL CHECK(json_valid(metrics_json) AND ${metrics}),
    payload_policy TEXT NOT NULL CHECK(payload_policy IN ('sanitized_trace','metadata_only')),
    metadata_redacted INTEGER NOT NULL CHECK(metadata_redacted IN (0,1)),
    metadata_redaction_reason TEXT CHECK(metadata_redaction_reason IS NULL OR metadata_redaction_reason IN ('policy','secret_pattern','size_limit','invalid_metadata')),
    trace_count INTEGER NOT NULL CHECK(trace_count BETWEEN 0 AND 512),
    CHECK((metadata_redacted=0 AND metadata_redaction_reason IS NULL) OR (metadata_redacted=1 AND metadata_redaction_reason IS NOT NULL)),
    CHECK(coalesce((outcome='succeeded' AND http_status IN (200,202) AND http_status_kind='prepared' AND error_code IS NULL)
      OR (outcome='failed' AND http_status BETWEEN 400 AND 599 AND http_status_kind='prepared' AND error_code IS NOT NULL)
      OR (outcome='cancelled' AND http_status IS NULL AND http_status_kind='not_applicable' AND error_code='REQUEST_CANCELLED'),0))
  ) STRICT`,
  `CREATE TABLE IF NOT EXISTS trace_events (
    request_id TEXT NOT NULL REFERENCES requests(request_id), seq INTEGER NOT NULL CHECK(seq BETWEEN 1 AND 512),
    occurred_at TEXT NOT NULL, type TEXT NOT NULL CHECK(type IN ('route','action','observation','answer','summarize','fallback','handoff')),
    node TEXT NOT NULL CHECK(node IN ('contexto','roteador','react','planExecute','executarPlano','reflect','revisar','ferramentas','resposta','local','team','supervisor','analista','planejador','executor')),
    payload_json TEXT NOT NULL CHECK(length(CAST(payload_json AS BLOB))<=16384 AND json_valid(payload_json) AND (${payloadChecks})),
    redacted INTEGER NOT NULL CHECK(redacted IN (0,1)),
    redaction_reason TEXT CHECK(redaction_reason IS NULL OR redaction_reason IN ('policy','secret_pattern','size_limit','invalid_metadata')),
    PRIMARY KEY(request_id,seq),
    CHECK((redacted=0 AND redaction_reason IS NULL) OR (redacted=1 AND redaction_reason IS NOT NULL)),
    CHECK((type='handoff' AND node='supervisor') OR (type='route' AND node='roteador') OR (type='action' AND node IN ('react','executarPlano','reflect','analista','executor'))
      OR (type='observation' AND node='ferramentas') OR (type='answer' AND node IN ('resposta','local'))
      OR (type='summarize' AND node='contexto') OR (type='fallback' AND node IN ('roteador','react','planExecute','executarPlano','reflect','revisar','supervisor','analista','planejador','executor')))
  ) STRICT`,
] as const;
