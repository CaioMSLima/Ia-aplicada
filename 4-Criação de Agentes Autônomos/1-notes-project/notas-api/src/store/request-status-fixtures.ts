import { emptyRequestMetrics, requestSnapshotSchema, type RequestRecord } from "../domain/request-observation.js";
export const statusAt="2026-11-04T12:00:00.000Z";
export function requestFixture(n=1, outcome:RequestRecord["outcome"]="succeeded",durationMs=10,finishedAt=statusAt) {
  return requestSnapshotSchema.parse({request:{schemaVersion:1,requestId:"00000000-0000-4000-8000-"+n.toString(16).padStart(12,"0"),
    startedAt:new Date(Date.parse(finishedAt)-durationMs).toISOString(),finishedAt,durationMs,outcome,
    httpStatus:outcome==="succeeded"?200:outcome==="failed"?500:null,httpStatusKind:outcome==="cancelled"?"not_applicable":"prepared",
    mode:"llm",userId:"private-canary-user",conversationId:null,errorCode:outcome==="succeeded"?null:outcome==="failed"?"INTERNAL_ERROR":"REQUEST_CANCELLED",
    metricsStatus:outcome==="succeeded"?"complete":"partial",metrics:{...emptyRequestMetrics(),promptTokens:10,summaryPromptTokens:20,route:"react",modelUsed:outcome==="succeeded"?"paid/model":null},
    payloadPolicy:"metadata_only",metadataRedacted:false,metadataRedactionReason:null,traceCount:0},trace:[]});
}
