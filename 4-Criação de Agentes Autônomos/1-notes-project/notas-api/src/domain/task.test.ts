import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createTaskInputSchema,
  listTasksInputSchema,
  taskIdInputSchema,
  taskSchema,
} from "./task.js";

const validId = "123e4567-e89b-42d3-a456-426614174000";

test("criação remove espaços nas extremidades e preserva espaços internos", () => {
  const input = { title: " \tComprar  pão\n " };
  const result = createTaskInputSchema.safeParse(input);

  assert.equal(result.success, true);
  if (!result.success) assert.fail("Título válido foi rejeitado.");
  assert.deepEqual(result.data, { title: "Comprar  pão" });
  assert.equal(input.title, " \tComprar  pão\n ", "Entrada original foi modificada.");
});

test("criação aceita os limites de 1 e 120 após aparar espaços", () => {
  for (const length of [1, 120]) {
    const title = "a".repeat(length);
    assert.deepEqual(createTaskInputSchema.parse({ title: `  ${title}  ` }), { title });
  }
});

test("criação rejeita título vazio, só espaços ou acima de 120", () => {
  for (const title of ["", " \t\n ", "a".repeat(121), ` ${"a".repeat(121)} `]) {
    const result = createTaskInputSchema.safeParse({ title });
    assert.equal(result.success, false);
    if (result.success) assert.fail("Título inválido foi aceito.");
    assert.ok(result.error.issues.some((issue) => issue.path[0] === "title"));
  }
});

test("criação não converte valores não textuais em título", () => {
  for (const title of [undefined, null, 123, true, [], {}, ["Comprar pão"]]) {
    assert.equal(createTaskInputSchema.safeParse({ title }).success, false);
  }
  for (const input of [undefined, null, "Comprar pão", [], {}]) {
    assert.equal(createTaskInputSchema.safeParse(input).success, false);
  }
});

test("limite do título segue unidades UTF-16 inclusive com emoji", () => {
  assert.equal(createTaskInputSchema.safeParse({ title: "😀".repeat(60) }).success, true);
  assert.equal(createTaskInputSchema.safeParse({ title: "😀".repeat(61) }).success, false);
  assert.equal(createTaskInputSchema.safeParse({ title: "á".repeat(120) }).success, true);
});

test("validação permite repetir um título sem manter estado", () => {
  const first = createTaskInputSchema.parse({ title: "Comprar pão" });
  const second = createTaskInputSchema.parse({ title: "Comprar pão" });
  assert.deepEqual(first, second);
  assert.notEqual(first, second);
});

test("criação rejeita tentativa de definir ID, estado ou campos extras", () => {
  for (const extra of [{ id: validId }, { status: "done" }, { description: "extra" }]) {
    assert.equal(createTaskInputSchema.safeParse({ title: "Comprar pão", ...extra }).success, false);
  }
});

test("listagem aceita cada filtro e usa all somente quando ausente", () => {
  assert.deepEqual(listTasksInputSchema.parse({}), { filter: "all" });
  assert.deepEqual(listTasksInputSchema.parse({ filter: undefined }), { filter: "all" });
  for (const filter of ["all", "open", "done"]) {
    assert.deepEqual(listTasksInputSchema.parse({ filter }), { filter });
  }
});

test("listagem rejeita filtro vazio, desconhecido, não textual ou repetido", () => {
  for (const filter of ["", " ", "OPEN", "pending", " open ", null, 0, ["open", "done"]]) {
    assert.equal(listTasksInputSchema.safeParse({ filter }).success, false);
  }
  assert.equal(listTasksInputSchema.safeParse({ filter: "all", limit: 10 }).success, false);
  assert.equal(listTasksInputSchema.safeParse(null).success, false);
});

test("identificação exige UUID e rejeita campos adicionais", () => {
  assert.deepEqual(taskIdInputSchema.parse({ id: validId }), { id: validId });
  for (const id of [undefined, null, "", "123", 123, ` ${validId} `, [validId]]) {
    assert.equal(taskIdInputSchema.safeParse({ id }).success, false);
  }
  assert.equal(taskIdInputSchema.safeParse({ id: validId, title: "Outro" }).success, false);
});

test("entidade exige ID, título e estado open ou done", () => {
  for (const status of ["open", "done"]) {
    const task = { id: validId, title: "Comprar pão", status };
    assert.deepEqual(taskSchema.parse(task), task);
  }
  for (const status of [undefined, "all", "pending", true]) {
    assert.equal(taskSchema.safeParse({ id: validId, title: "Comprar pão", status }).success, false);
  }
  assert.equal(taskSchema.safeParse({ title: "Comprar pão", status: "open" }).success, false);
  assert.equal(taskSchema.safeParse({ id: validId, status: "open" }).success, false);
  assert.equal(taskSchema.safeParse({ id: validId, title: "Comprar pão", status: "open", extra: 1 }).success, false);
});
