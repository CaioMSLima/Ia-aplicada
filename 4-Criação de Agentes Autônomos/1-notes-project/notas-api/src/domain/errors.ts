export interface ValidationDetail {
  readonly field: string;
  readonly message: string;
}

export class ValidationError extends Error {
  readonly code = "VALIDATION_ERROR";

  constructor(readonly details: readonly ValidationDetail[]) {
    super("Uma ou mais entradas são inválidas.");
    this.name = "ValidationError";
  }
}

export class TaskNotFoundError extends Error {
  readonly code = "TASK_NOT_FOUND";

  constructor(readonly id: string) {
    super("Tarefa não encontrada.");
    this.name = "TaskNotFoundError";
  }
}

export class TaskIdGenerationError extends Error {
  constructor() {
    super("Não foi possível gerar um identificador único válido.");
    this.name = "TaskIdGenerationError";
  }
}
export class StorageError extends Error {
  constructor(readonly code: string, message: string) { super(message); this.name = new.target.name; }
}
export class StorageReadError extends StorageError {
  constructor() { super("STORAGE_READ_ERROR", "Não foi possível ler o arquivo de tarefas."); }
}
export class StorageWriteError extends StorageError {
  constructor() { super("STORAGE_WRITE_ERROR", "Não foi possível finalizar a gravação. Confira os dados antes de repetir a operação."); }
}
export class StorageFormatError extends StorageError {
  constructor() { super("STORAGE_FORMAT_ERROR", "Arquivo de tarefas inválido. O conteúdo foi preservado."); }
}
export class StorageBusyError extends StorageError {
  constructor() { super("STORAGE_BUSY", "Arquivo de tarefas ocupado. Tente novamente após o término do outro comando; se persistir, verifique o lock."); }
}
