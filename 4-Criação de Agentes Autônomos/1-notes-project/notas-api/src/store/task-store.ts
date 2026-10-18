import type { Task, TaskStatus } from "../domain/task.js";

export interface TaskStore {
  /** Retorna false se o ID já existir, preservando a tarefa armazenada. */
  insert(task: Readonly<Task>): Promise<boolean>;
  /** Retorna uma cópia da tarefa ou undefined se o ID não existir. */
  getById(id: string): Promise<Task | undefined>;
  /** Retorna uma coleção independente, com cópias das tarefas. */
  list(): Promise<Task[]>;
  /** Atualiza somente o estado e retorna uma cópia, ou undefined se o ID não existir. */
  updateStatus(id: string, status: TaskStatus): Promise<Task | undefined>;
  /** Retorna false se o ID não existir, sem alterar as demais tarefas. */
  remove(id: string): Promise<boolean>;
}
