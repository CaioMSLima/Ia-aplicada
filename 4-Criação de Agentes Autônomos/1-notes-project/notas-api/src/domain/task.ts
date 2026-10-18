import { z } from "zod";

export const taskIdSchema = z.uuid();
export const taskStatusSchema = z.enum(["open", "done"]);
export const taskFilterSchema = z.enum(["all", "open", "done"]);

// O tamanho é medido em unidades UTF-16, após remover espaços nas extremidades.
export const taskTitleSchema = z.string().trim()
  .min(1, "O título é obrigatório.")
  .refine((title) => title.length <= 120, "O título deve ter no máximo 120 caracteres.");

export const taskSchema = z.strictObject({
  id: taskIdSchema,
  title: taskTitleSchema,
  status: taskStatusSchema,
});

export const createTaskInputSchema = z.strictObject({
  title: taskTitleSchema,
});

export const listTasksInputSchema = z.strictObject({
  filter: taskFilterSchema.default("all"),
});

export const taskIdInputSchema = z.strictObject({
  id: taskIdSchema,
});

export type Task = z.infer<typeof taskSchema>;
export type TaskStatus = z.infer<typeof taskStatusSchema>;
export type TaskFilter = z.infer<typeof taskFilterSchema>;
export type CreateTaskInput = z.infer<typeof createTaskInputSchema>;
export type ListTasksInput = z.infer<typeof listTasksInputSchema>;
export type TaskIdInput = z.infer<typeof taskIdInputSchema>;
