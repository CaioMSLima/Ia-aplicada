import type { ZodType } from "zod";
import { ValidationError } from "./errors.js";

export function validate<T>(schema: ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ValidationError(result.error.issues.map((issue) => ({
      field: issue.path.map(String).join("."),
      message: issue.message,
    })));
  }
  return result.data;
}
