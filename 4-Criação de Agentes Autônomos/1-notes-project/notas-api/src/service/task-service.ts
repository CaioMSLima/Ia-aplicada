import { TaskIdGenerationError, TaskNotFoundError } from "../domain/errors.js";
import {
  createTaskInputSchema, listTasksInputSchema, taskIdInputSchema, taskIdSchema,
  type Task,
} from "../domain/task.js";
import { validate } from "../domain/validate.js";
import type { TaskStore } from "../store/task-store.js";

export class TaskService {
  constructor(private readonly store: TaskStore, private readonly generateId: () => string) {}

  async create(input: unknown): Promise<Task> {
    const { title } = validate(createTaskInputSchema, input);
    for (let attempt = 0; attempt < 5; attempt++) {
      const result = taskIdSchema.safeParse(this.generateId());
      if (!result.success) throw new TaskIdGenerationError();
      const task: Task = { id: result.data, title, status: "open" };
      if (await this.store.insert(task)) return task;
    }
    throw new TaskIdGenerationError();
  }

  async list(input: unknown = {}): Promise<Task[]> {
    const { filter } = validate(listTasksInputSchema, input);
    return (await this.store.list()).filter((task) => filter === "all" || task.status === filter);
  }

  async complete(id: string): Promise<Task> {
    validate(taskIdInputSchema, { id });
    const task = await this.store.updateStatus(id, "done");
    if (!task) throw new TaskNotFoundError(id);
    return task;
  }

  async remove(id: string): Promise<void> {
    validate(taskIdInputSchema, { id });
    if (!await this.store.remove(id)) throw new TaskNotFoundError(id);
  }
}
