import { TaskNotFoundError, ValidationError } from "../domain/errors.js";

export class HttpError extends Error {
  constructor(readonly status: number, readonly code: string, message: string,
    readonly headers: Record<string, string> = {}) {
    super(message);
    this.name = "HttpError";
  }
}

export function toHttpError(error: unknown) {
  if (error instanceof ValidationError) {
    return { status: 400, headers: {}, body: { error: {
      code: error.code, message: error.message, details: error.details,
    } } };
  }
  if (error instanceof TaskNotFoundError) {
    return { status: 404, headers: {}, body: { error: { code: error.code, message: error.message } } };
  }
  if (error instanceof HttpError) {
    return { status: error.status, headers: error.headers,
      body: { error: { code: error.code, message: error.message } } };
  }
  return { status: 500, headers: {}, body: { error: {
    code: "INTERNAL_ERROR", message: "Erro interno do servidor.",
  } } };
}
