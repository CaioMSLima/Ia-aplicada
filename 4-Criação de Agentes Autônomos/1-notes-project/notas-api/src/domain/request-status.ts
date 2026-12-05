import { z } from "zod";
import { strategyIdSchema } from "./chat-routing.js";
import { technicalIdSchema, type RequestRecord } from "./request-observation.js";
import { addCount, addUsd, countSchema, decimalUsdSchema, requestUsageSchema, StatusAggregationError, type RequestUsage } from "./request-usage.js";

export const statusQuerySchema = z.strictObject({
  since: z.string().regex(/^[0-9]+$/).transform(Number).pipe(z.number().int().min(1).max(720)).default(24),
});
export const statusWindowSchema = z.strictObject({ from: z.iso.datetime(), to: z.iso.datetime() })
  .refine(v => Date.parse(v.from) <= Date.parse(v.to));
export type StatusWindow = z.infer<typeof statusWindowSchema>;
export const statusSourceRowSchema = z.strictObject({
  finishedAt: z.iso.datetime(), durationMs: z.number().nonnegative().finite(),
  outcome: z.enum(["succeeded", "failed", "cancelled"]), route: strategyIdSchema.nullable(),
  modelUsed: technicalIdSchema.nullable(), promptTokens: countSchema.nullable(), summaryPromptTokens: countSchema.nullable(),
  usage: requestUsageSchema.nullable(),
});
export type StatusSourceRow = z.infer<typeof statusSourceRowSchema>;
export function statusRow(record: RequestRecord, usage?: RequestUsage): StatusSourceRow {
  return statusSourceRowSchema.parse({ finishedAt:record.finishedAt, durationMs:record.durationMs, outcome:record.outcome,
    route:record.metrics.route, modelUsed:record.metrics.modelUsed, promptTokens:record.metrics.promptTokens,
    summaryPromptTokens:record.metrics.summaryPromptTokens, usage:usage ?? null });
}
const tokenAggregate = z.strictObject({ knownSum:countSchema, total:countSchema.nullable(), unknownRequests:countSchema });
const costAggregate = z.strictObject({ currency:z.literal("USD"), knownSum:decimalUsdSchema, total:decimalUsdSchema.nullable(), unknownRequests:countSchema });
export const statsSchema = z.strictObject({
  total:countSchema, succeeded:countSchema, error:countSchema, cancelled:countSchema,
  tokens:z.strictObject({prompt:tokenAggregate,completion:tokenAggregate,total:tokenAggregate}), cost:costAggregate,
  latency:z.strictObject({unit:z.literal("ms"),samples:countSchema,p50:z.number().nonnegative().finite().nullable(),p95:z.number().nonnegative().finite().nullable()}),
}).refine(v => v.total === v.succeeded + v.error + v.cancelled && v.latency.samples === v.total
  && [...Object.values(v.tokens),v.cost].every(c => c.unknownRequests <= v.total
    && (c.unknownRequests ? c.total === null : c.total === c.knownSum))
  && (v.total ? v.latency.p50 !== null && v.latency.p95 !== null && v.latency.p50 <= v.latency.p95
    : v.latency.p50 === null && v.latency.p95 === null));
export type RequestStats = z.infer<typeof statsSchema>;
export const statusResponseSchema = z.strictObject({
  schemaVersion:z.literal(1), generatedAt:z.iso.datetime(), sinceHours:z.number().int().min(1).max(720),
  window:z.strictObject({from:z.iso.datetime(),to:z.iso.datetime(),field:z.literal("finishedAt"),inclusive:z.literal(true)}),
  groupByModel:z.literal("final"), summary:statsSchema,
  byRoute:z.array(z.strictObject({route:strategyIdSchema.nullable(),stats:statsSchema})),
  byModel:z.array(z.strictObject({model:technicalIdSchema.nullable(),stats:statsSchema})),
}).refine(v => v.generatedAt === v.window.to
  && Date.parse(v.window.to)-Date.parse(v.window.from) === v.sinceHours*3_600_000);
export type RequestStatus = z.infer<typeof statusResponseSchema>;
export function summarizeRequests(rows: readonly StatusSourceRow[]): RequestStats {
  const result: RequestStats = { total:0,succeeded:0,error:0,cancelled:0,
    tokens:{prompt:{knownSum:0,total:0,unknownRequests:0},completion:{knownSum:0,total:0,unknownRequests:0},total:{knownSum:0,total:0,unknownRequests:0}},
    cost:{currency:"USD",knownSum:"0",total:"0",unknownRequests:0},latency:{unit:"ms",samples:0,p50:null,p95:null} };
  const durations: number[] = [];
  for (const row of rows) {
    result.total = addCount(result.total,1);
    const outcome = row.outcome === "failed" ? "error" : row.outcome;
    result[outcome] = addCount(result[outcome],1);
    durations.push(row.durationMs);
    for (const key of ["prompt","completion","total"] as const) {
      const aggregate = result.tokens[key];
      const known = row.usage ? row.usage.tokens[key].knownSum
        : key === "prompt" ? addCount(row.promptTokens ?? 0, row.summaryPromptTokens ?? 0) : 0;
      aggregate.knownSum = addCount(aggregate.knownSum,known);
      if (!row.usage || !row.usage.scopeComplete || row.usage.tokens[key].unknownAttempts) aggregate.unknownRequests++;
    }
    result.cost.knownSum = addUsd(result.cost.knownSum,row.usage?.cost.knownSum ?? "0");
    if (!row.usage || !row.usage.scopeComplete || row.usage.cost.unknownAttempts) result.cost.unknownRequests++;
  }
  for (const aggregate of Object.values(result.tokens)) aggregate.total = aggregate.unknownRequests ? null : aggregate.knownSum;
  result.cost.total = result.cost.unknownRequests ? null : result.cost.knownSum;
  durations.sort((a,b)=>a-b);
  result.latency.samples = durations.length;
  if (durations.length) {
    result.latency.p50 = durations[Math.ceil(.50*durations.length)-1];
    result.latency.p95 = durations[Math.ceil(.95*durations.length)-1];
  }
  return statsSchema.parse(result);
}
export function aggregateStatus(input: readonly StatusSourceRow[], sinceHours:number, generatedAt:string): RequestStatus {
  try {
    const rows = input.map(row=>statusSourceRowSchema.parse(row));
    const group = <K extends "route"|"modelUsed">(key:K) => {
      const buckets = new Map<StatusSourceRow[K],StatusSourceRow[]>();
      for (const row of rows) { const bucket=buckets.get(row[key])??[];bucket.push(row);buckets.set(row[key],bucket); }
      return [...buckets].sort(([a],[b])=>a===null?b===null?0:1:b===null?-1:a<b?-1:a>b?1:0)
        .map(([dimension,values])=>({dimension,stats:summarizeRequests(values)}));
    };
    return statusResponseSchema.parse({schemaVersion:1,generatedAt,sinceHours,
      window:{from:new Date(Date.parse(generatedAt)-sinceHours*3_600_000).toISOString(),to:generatedAt,field:"finishedAt",inclusive:true},
      groupByModel:"final",summary:summarizeRequests(rows),
      byRoute:group("route").map(v=>({route:v.dimension,stats:v.stats})),
      byModel:group("modelUsed").map(v=>({model:v.dimension,stats:v.stats}))});
  } catch { throw new StatusAggregationError(); }
}
