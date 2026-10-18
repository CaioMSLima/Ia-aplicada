import { z } from "zod";
import { taskIdSchema, taskStatusSchema } from "../domain/task.js";
import { StorageFormatError } from "../domain/errors.js";

export const storedTaskSchema = z.strictObject({
  id: taskIdSchema,
  title: z.string().refine(title => title === title.trim() && title.length >= 1 && title.length <= 120),
  status: taskStatusSchema,
});
export const taskFileSchema = z.strictObject({
  version: z.literal(1),
  tasks: z.array(storedTaskSchema).refine(tasks => new Set(tasks.map(task => task.id)).size === tasks.length),
});
export type TaskDocument = z.infer<typeof taskFileSchema>;

export function validateTaskDocument(input: unknown): TaskDocument {
  const parsed = taskFileSchema.safeParse(input);
  if (!parsed.success) throw new StorageFormatError();
  return parsed.data;
}
