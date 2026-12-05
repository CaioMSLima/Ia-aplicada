import { ApprovalError } from "../domain/approval.js";
import { TaskNotFoundError, ValidationError } from "../domain/errors.js";
import { IncidentNotFoundError, OpsStorageError } from "../domain/incident.js";
import { ServiceNotFoundError } from "../domain/ops.js";
import { ConversationNotFoundError, ConversationStorageError } from "../domain/conversation.js";
import { LlmProviderError, ModelUnavailableError, getFallbackDiagnostics, ChatTimeoutError, ChatExecutionLimitError } from "../domain/llm.js";

import { EmbeddingUnavailableError, MemoryStorageError } from "../domain/memory.js";
import { ContextBuildError } from "../context/context-builder.js";
import { ChatStrategyUnavailableError } from "../domain/chat-routing.js";
import { RequestStorageError, RequestObservationError, RequestNotFoundError } from "../domain/request-observation.js";

import { StatusAggregationError } from "../domain/request-usage.js";

export class HttpError extends Error {
  constructor(readonly status: number, readonly code: string, message: string,
    readonly headers: Record<string, string> = {}) {
    super(message);
    this.name = "HttpError";
  }
}

export function toHttpError(error: unknown) {
  if(error instanceof ApprovalError)return {status:error.status,headers:{},body:{error:{code:error.code,message:error.message}}};
  if(error instanceof StatusAggregationError)return {status:500,headers:{},body:{error:{code:error.code,message:error.message}}};
  if(error instanceof RequestStorageError || error instanceof RequestObservationError || error instanceof RequestNotFoundError)
    return {status:error instanceof RequestNotFoundError?404:500,headers:{},body:{error:{code:error.code,message:error.message}}};
  const diagnostics = getFallbackDiagnostics(error);
  if (error instanceof ChatStrategyUnavailableError) {
    return { status: 422, headers: {}, body: { error: { code: error.code, message: error.message } } };
  }
  if (error instanceof EmbeddingUnavailableError || error instanceof MemoryStorageError) {
    return { status: error instanceof EmbeddingUnavailableError ? 503 : 500, headers: {}, body: { error: { code: error.code, message: error.message } } };
  }
  if (error instanceof LlmProviderError || error instanceof ChatTimeoutError || error instanceof ChatExecutionLimitError) {
    const status = error instanceof ModelUnavailableError ? 503 : error instanceof LlmProviderError ? 502 : error instanceof ChatTimeoutError ? 504 : 422;
    return { status, headers: {}, body: { error: { code: error.code, message: error.message }, ...(diagnostics ? { diagnostics } : {}) } };
  }
  if (error instanceof ValidationError) {
    return { status: 400, headers: {}, body: { error: {
      code: error.code, message: error.message, details: error.details,
    } } };
  }
  if (error instanceof TaskNotFoundError || error instanceof IncidentNotFoundError || error instanceof ServiceNotFoundError || error instanceof ConversationNotFoundError) {
    return { status: 404, headers: {}, body: { error: { code: error.code, message: error.message } } };
  }
  if (error instanceof OpsStorageError || error instanceof ConversationStorageError || error instanceof ContextBuildError) {
    return { status: 500, headers: {}, body: { error: { code: error.code, message: error.message } } };
  }
  if (error instanceof HttpError) {
    return { status: error.status, headers: error.headers,
      body: { error: { code: error.code, message: error.message } } };
  }
  return { status: 500, headers: {}, body: { error: {
    code: "INTERNAL_ERROR", message: "Erro interno do servidor.",
  } } };
}
