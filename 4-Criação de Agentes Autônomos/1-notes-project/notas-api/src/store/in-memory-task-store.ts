import type { Task, TaskStatus } from "../domain/task.js";
import type { TaskStore } from "./task-store.js";

export class InMemoryTaskStore implements TaskStore {
  readonly #tasks = new Map<string, Task>();

  async insert(task: Readonly<Task>): Promise<boolean> {
    if (this.#tasks.has(task.id)) return false;

    this.#tasks.set(task.id, { ...task });
    return true;
  }

  async getById(id: string): Promise<Task | undefined> {
    const task = this.#tasks.get(id);
    return task === undefined ? undefined : { ...task };
  }

  async list(): Promise<Task[]> {
    return Array.from(this.#tasks.values(), (task) => ({ ...task }));
  }

  async updateStatus(id: string, status: TaskStatus): Promise<Task | undefined> {
    const task = this.#tasks.get(id);
    if (task === undefined) return undefined;

    const updated = { ...task, status };
    this.#tasks.set(id, updated);
    return { ...updated };
  }

  async remove(id: string): Promise<boolean> {
    return this.#tasks.delete(id);
  }
}
