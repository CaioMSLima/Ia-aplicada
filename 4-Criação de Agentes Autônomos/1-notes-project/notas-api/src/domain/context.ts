export class ContextBuildError extends Error {
  readonly code = "CONTEXT_BUILD_ERROR";
  constructor() { super("Não foi possível preparar o contexto da conversa."); this.name = "ContextBuildError"; }
}
