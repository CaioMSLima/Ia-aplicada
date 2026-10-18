import type { Task, TaskStatus } from "../domain/task.js";
import type { TaskStore } from "./task-store.js";
import { TaskFile, type TaskFileIO } from "./task-file.js";
import { validateTaskDocument } from "./task-file-schema.js";

export class JsonTaskStore implements TaskStore {
  private readonly file: TaskFile;
  constructor(path: string, io?: TaskFileIO) { this.file = new TaskFile(path, io); }

  async insert(task: Readonly<Task>): Promise<boolean> {
    const input = validateTaskDocument({ version: 1, tasks: [task] }).tasks[0]!;
    return this.file.mutate(document => {
      if (document.tasks.some(existing => existing.id === input.id)) return { value: false, changed: false };
      document.tasks.push(input);
      return { value: true, changed: true };
    });
  }
  async getById(id: string): Promise<Task | undefined> {
    return (await this.file.read()).tasks.find(task => task.id === id);
  }
  async list(): Promise<Task[]> { return (await this.file.read()).tasks; }
  async updateStatus(id: string, status: TaskStatus): Promise<Task | undefined> {
    return this.file.mutate(document => {
      const task = document.tasks.find(task => task.id === id);
      if (!task) return { value: undefined, changed: false };
      const changed = task.status !== status;
      task.status = status;
      return { value: { ...task }, changed };
    });
  }
  async remove(id: string): Promise<boolean> {
    return this.file.mutate(document => {
      const index = document.tasks.findIndex(task => task.id === id);
      if (index < 0) return { value: false, changed: false };
      document.tasks.splice(index, 1);
      return { value: true, changed: true };
    });
  }
}
