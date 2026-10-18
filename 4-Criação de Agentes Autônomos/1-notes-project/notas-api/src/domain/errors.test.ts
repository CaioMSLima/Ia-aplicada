import assert from "node:assert/strict";
import { test } from "node:test";
import { ValidationError } from "./errors.js";
import { createTaskInputSchema } from "./task.js";

test("falha de schema pode ser representada como erro de domínio com detalhes públicos", () => {
  const result = createTaskInputSchema.safeParse({ title: "  " });
  if (result.success) assert.fail("Título vazio foi aceito.");

  const error = new ValidationError(result.error.issues.map((issue) => ({
    field: issue.path.join("."),
    message: issue.message,
  })));

  assert.ok(error instanceof Error);
  assert.ok(error instanceof ValidationError);
  assert.equal(error.code, "VALIDATION_ERROR");
  assert.equal(error.name, "ValidationError");
  assert.deepEqual(error.details, [{ field: "title", message: "O título é obrigatório." }]);
  assert.equal("statusCode" in error, false);
  assert.equal("exitCode" in error, false);
});
