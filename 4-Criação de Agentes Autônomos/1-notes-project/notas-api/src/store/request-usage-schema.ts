import { z } from "zod";
import { requestUsageSchema } from "../domain/request-usage.js";
import { jsonChecks } from "./request-schema.js";
const checks=jsonChecks(z.toJSONSchema(requestUsageSchema,{unrepresentable:"any"}) as Record<string,unknown>,"usage_json");
const value=(path:string)=>"json_extract(usage_json,'$."+path+"')";
const accumulators=["tokens.prompt","tokens.completion","tokens.total","cost"];
const invariants=accumulators.map(p=>`(${value(p+".unknownAttempts")}<=${value("attempts")} AND (${value("attempts")}>0 OR (${value(p+".knownSum")}=${p==="cost"?"'0'":"0"} AND ${value(p+".unknownAttempts")}=0)))`).join(" AND ");
export const REQUEST_USAGE_SCHEMA=`CREATE TABLE IF NOT EXISTS request_usage (
  request_id TEXT PRIMARY KEY NOT NULL REFERENCES requests(request_id),
  usage_json TEXT NOT NULL CHECK(json_valid(usage_json) AND ${checks} AND ${invariants}
    AND length(${value("cost.knownSum")}) BETWEEN 1 AND 700
    AND ${value("cost.knownSum")} NOT GLOB '*[^0-9.]*')
) STRICT`;
export const REQUEST_STATUS_INDEX="CREATE INDEX IF NOT EXISTS requests_finished_jd ON requests(julianday(finished_at))";
