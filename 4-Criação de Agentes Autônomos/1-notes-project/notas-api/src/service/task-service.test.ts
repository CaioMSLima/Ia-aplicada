import assert from "node:assert/strict";
import { test } from "node:test";
import { TaskIdGenerationError, TaskNotFoundError, ValidationError } from "../domain/errors.js";
import { InMemoryTaskStore } from "../store/in-memory-task-store.js";
import { TaskService } from "./task-service.js";

const id1 = "123e4567-e89b-42d3-a456-426614174000";
const id2 = "123e4567-e89b-42d3-a456-426614174001";
const missing = "123e4567-e89b-42d3-a456-426614174002";
function fixture() {
  const store = new InMemoryTaskStore();
  const ids = [id1, id2];
  const service = new TaskService(store, () => ids.shift() ?? missing);
  return { store, service };
}

test("service cria tarefas abertas, normaliza título e permite títulos repetidos com IDs distintos", async () => {
  const { service } = fixture();
  const first = (await service.create({ title: "  Comprar pão  " }));
  const second = (await service.create({ title: "Comprar pão" }));
  assert.deepEqual(first, { id: id1, title: "Comprar pão", status: "open" });
  assert.deepEqual(second, { ...first, id: id2 });
  first.title = "Alterado fora do service";
  assert.equal((await service.list())[0]?.title, "Comprar pão");
});

test("service lista all/open/done e aplica filtro padrão", async () => {
  const { service } = fixture();
  const open = (await service.create({ title: "Aberta" }));
  const done = (await service.create({ title: "Concluída" }));
  (await service.complete(done.id));
  assert.deepEqual((await service.list({ filter: "open" })), [open]);
  assert.deepEqual((await service.list({ filter: "done" })), [{ ...done, status: "done" }]);
  assert.deepEqual((await service.list()), (await service.list({ filter: "all" })));
  assert.equal((await service.list()).length, 2);
});

test("service retorna listas vazias quando não há correspondências", async () => {
  const { service } = fixture();
  for (const filter of ["all", "open", "done"]) assert.deepEqual((await service.list({ filter })), []);
  (await service.create({ title: "Aberta" }));
  assert.deepEqual((await service.list({ filter: "done" })), []);
});

test("entradas inválidas falham antes da geração de ID ou mutação", async () => {
  let calls = 0;
  const store = new InMemoryTaskStore();
  const service = new TaskService(store, () => { calls++; return id1; });
  for (const input of [{}, { title: " " }, { title: 1 }, { title: "a".repeat(121) }, { title: "Ok", status: "done" }]) {
    await assert.rejects(async () => (await service.create(input)), ValidationError);
  }
  assert.equal(calls, 0);
  for (const filter of ["", "unknown", null]) await assert.rejects(async () => (await service.list({ filter })), ValidationError);
  await assert.rejects(async () => (await service.complete("bad-id")), ValidationError);
  await assert.rejects(async () => (await service.remove("bad-id")), ValidationError);
  assert.deepEqual((await store.list()), []);
});

test("colisão de ID não sobrescreve a tarefa e tenta novo ID", async () => {
  const store = new InMemoryTaskStore();
  const ids = [id1, id1, id2];
  const service = new TaskService(store, () => ids.shift() ?? id2);
  const first = (await service.create({ title: "Primeira" }));
  const second = (await service.create({ title: "Segunda" }));
  assert.notEqual(first.id, second.id);
  assert.deepEqual((await store.getById(first.id)), first);
});

test("gerador inválido ou colisões persistentes falham sem alterar dados nem entrar em loop", async () => {
  const store = new InMemoryTaskStore();
  await assert.rejects(async () => new TaskService(store, () => "invalid").create({ title: "Ok" }), TaskIdGenerationError);
  const service = new TaskService(store, () => id1);
  const first = (await service.create({ title: "Original" }));
  await assert.rejects(async () => (await service.create({ title: "Outra" })), TaskIdGenerationError);
  assert.deepEqual((await store.list()), [first]);
});

test("conclusão preserva ID/título e outras tarefas e é idempotente", async () => {
  const { service } = fixture();
  const first = (await service.create({ title: "Primeira" }));
  const other = (await service.create({ title: "Outra" }));
  const done = (await service.complete(first.id));
  assert.deepEqual(done, { ...first, status: "done" });
  assert.deepEqual((await service.complete(first.id)), done);
  assert.deepEqual((await service.list({ filter: "open" })), [other]);
  assert.deepEqual((await service.list({ filter: "done" })), [done]);
});

test("concluir/remover ID inexistente retorna erro de domínio sem alterar a coleção", async () => {
  const { service } = fixture();
  const first = (await service.create({ title: "Original" }));
  await assert.rejects(async () => (await service.complete(missing)), TaskNotFoundError);
  await assert.rejects(async () => (await service.remove(missing)), TaskNotFoundError);
  assert.deepEqual((await service.list()), [first]);
});

test("remoção aceita abertas/concluídas e repetir remoção é erro", async () => {
  for (const complete of [false, true]) {
    const { service } = fixture();
    const first = (await service.create({ title: "Remover" }));
    const other = (await service.create({ title: "Manter" }));
    if (complete) (await service.complete(first.id));
    (await service.remove(first.id));
    assert.deepEqual((await service.list()), [other]);
    await assert.rejects(async () => (await service.remove(first.id)), TaskNotFoundError);
    await assert.rejects(async () => (await service.complete(first.id)), TaskNotFoundError);
    assert.deepEqual((await service.list()), [other]);
  }
});
