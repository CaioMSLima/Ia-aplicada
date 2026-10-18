import assert from "node:assert/strict";
import { test } from "node:test";
import type { Task } from "../domain/task.js";
import { InMemoryTaskStore } from "./in-memory-task-store.js";
import type { TaskStore } from "./task-store.js";

const firstId = "123e4567-e89b-42d3-a456-426614174000";
const secondId = "123e4567-e89b-42d3-a456-426614174001";

function makeTask(id = firstId, status: Task["status"] = "open"): Task {
  return { id, title: "Comprar pão", status };
}

test("nova store começa vazia e não encontra IDs inexistentes", async () => {
  const store: TaskStore = new InMemoryTaskStore();
  assert.deepEqual((await store.list()), []);
  assert.equal((await store.getById(firstId)), undefined);
});

test("inserção permite consultar a tarefa completa pelo ID", async () => {
  const store: TaskStore = new InMemoryTaskStore();
  const task = makeTask();

  assert.equal((await store.insert(task)), true);
  assert.deepEqual((await store.getById(task.id)), task);
});

test("listagem contém todas as tarefas, inclusive títulos iguais e estados distintos", async () => {
  const store: TaskStore = new InMemoryTaskStore();
  const open = makeTask(firstId);
  const done = makeTask(secondId, "done");
  (await store.insert(done));
  (await store.insert(open));

  const tasks = (await store.list()).sort((left, right) => left.id.localeCompare(right.id));
  assert.deepEqual(tasks, [open, done]);
});

test("consulta de ID inexistente não altera a coleção", async () => {
  const store: TaskStore = new InMemoryTaskStore();
  const task = makeTask();
  (await store.insert(task));

  assert.equal((await store.getById(secondId)), undefined);
  assert.deepEqual((await store.list()), [task]);
});

test("instâncias diferentes não compartilham tarefas", async () => {
  const first: TaskStore = new InMemoryTaskStore();
  const second: TaskStore = new InMemoryTaskStore();
  (await first.insert(makeTask(firstId)));
  assert.deepEqual((await second.list()), []);
  (await second.insert(makeTask(secondId)));

  assert.equal((await first.getById(secondId)), undefined);
  assert.equal((await second.getById(firstId)), undefined);
  assert.deepEqual((await first.list()), [makeTask(firstId)]);
  assert.deepEqual((await second.list()), [makeTask(secondId)]);
});

test("alterar a entrada depois da inserção não modifica a tarefa armazenada", async () => {
  const store: TaskStore = new InMemoryTaskStore();
  const task = makeTask();
  (await store.insert(task));
  task.id = secondId;
  task.title = "Título alterado";
  task.status = "done";

  assert.deepEqual((await store.getById(firstId)), makeTask());
  assert.equal((await store.getById(secondId)), undefined);
});

test("alterar o resultado de uma busca não modifica o armazenamento", async () => {
  const store: TaskStore = new InMemoryTaskStore();
  (await store.insert(makeTask()));
  const found = (await store.getById(firstId));
  assert.ok(found);
  found.id = secondId;
  found.title = "Título alterado";
  found.status = "done";

  assert.deepEqual((await store.getById(firstId)), makeTask());
  assert.equal((await store.getById(secondId)), undefined);
});

test("alterar tarefas ou a coleção retornada pela listagem não modifica a store", async () => {
  const store: TaskStore = new InMemoryTaskStore();
  (await store.insert(makeTask()));
  const listed = (await store.list());
  const task = listed[0];
  assert.ok(task);
  task.id = secondId;
  task.title = "Título alterado";
  task.status = "done";
  listed.pop();
  listed.push(makeTask(secondId));

  assert.deepEqual((await store.list()), [makeTask()]);
  assert.equal((await store.getById(secondId)), undefined);
});

test("inserção com ID repetido é recusada sem sobrescrever nenhuma tarefa", async () => {
  const store: TaskStore = new InMemoryTaskStore();
  const original = makeTask();
  const other = makeTask(secondId);
  (await store.insert(original));
  (await store.insert(other));

  assert.equal((await store.insert({ ...original, title: "Outro título", status: "done" })), false);
  assert.deepEqual((await store.getById(firstId)), original);
  assert.deepEqual((await store.getById(secondId)), other);
  assert.equal((await store.list()).length, 2);
});

test("atualização altera somente o estado da tarefa identificada", async () => {
  const store: TaskStore = new InMemoryTaskStore();
  const original = makeTask();
  const other = { ...makeTask(secondId), title: "Outra tarefa" };
  (await store.insert(original));
  (await store.insert(other));
  const previous = (await store.getById(firstId));
  const previousList = (await store.list());

  const updated = (await store.updateStatus(firstId, "done"));

  assert.deepEqual(updated, { ...original, status: "done" });
  assert.deepEqual((await store.getById(firstId)), updated);
  assert.deepEqual((await store.getById(secondId)), other);
  assert.equal((await store.list()).length, 2);
  assert.deepEqual(previous, original);
  assert.deepEqual(previousList, [original, other]);
  assert.equal(original.status, "open");
});

test("atualizar ID inexistente retorna undefined sem inserir ou alterar tarefas", async () => {
  const store: TaskStore = new InMemoryTaskStore();
  assert.equal((await store.updateStatus(firstId, "done")), undefined);
  assert.deepEqual((await store.list()), []);
  (await store.insert(makeTask()));

  assert.equal((await store.updateStatus(secondId, "done")), undefined);
  assert.equal((await store.getById(secondId)), undefined);
  assert.deepEqual((await store.list()), [makeTask()]);
});

test("repetir o mesmo estado preserva a tarefa sem duplicá-la", async () => {
  const store: TaskStore = new InMemoryTaskStore();
  (await store.insert(makeTask()));
  const firstUpdate = (await store.updateStatus(firstId, "done"));
  const secondUpdate = (await store.updateStatus(firstId, "done"));

  assert.deepEqual(firstUpdate, makeTask(firstId, "done"));
  assert.deepEqual(secondUpdate, firstUpdate);
  assert.notEqual(secondUpdate, firstUpdate);
  assert.deepEqual((await store.list()), [makeTask(firstId, "done")]);
});

test("resultados de atualização, busca e listagem continuam sendo cópias defensivas", async () => {
  const store: TaskStore = new InMemoryTaskStore();
  (await store.insert(makeTask()));
  const updated = (await store.updateStatus(firstId, "done"));
  const found = (await store.getById(firstId));
  const listed = (await store.list())[0];
  assert.ok(updated);
  assert.ok(found);
  assert.ok(listed);

  for (const returned of [updated, found, listed]) {
    returned.id = secondId;
    returned.title = "Tentativa de alteração externa";
    returned.status = "open";
  }

  assert.deepEqual((await store.getById(firstId)), makeTask(firstId, "done"));
  assert.equal((await store.getById(secondId)), undefined);
  assert.deepEqual((await store.list()), [makeTask(firstId, "done")]);
});

test("remoção de tarefa aberta ou concluída preserva as demais tarefas", async () => {
  for (const status of ["open", "done"] as const) {
    const store: TaskStore = new InMemoryTaskStore();
    const removed = makeTask(firstId, status);
    const other = makeTask(secondId);
    (await store.insert(removed));
    (await store.insert(other));
    const oldCopy = (await store.getById(firstId));
    assert.ok(oldCopy);

    assert.equal((await store.remove(firstId)), true);
    assert.equal((await store.getById(firstId)), undefined);
    assert.deepEqual((await store.list()), [other]);
    assert.deepEqual(oldCopy, removed);
    oldCopy.title = "Não deve restaurar a tarefa";
    assert.equal((await store.getById(firstId)), undefined);
  }
});

test("remover ID ausente ou já removido retorna false sem alterar outras tarefas", async () => {
  const store: TaskStore = new InMemoryTaskStore();
  assert.equal((await store.remove(firstId)), false);
  assert.deepEqual((await store.list()), []);
  (await store.insert(makeTask()));
  assert.equal((await store.remove(secondId)), false);
  assert.deepEqual((await store.list()), [makeTask()]);
  (await store.insert(makeTask(secondId)));

  assert.equal((await store.remove(firstId)), true);
  assert.equal((await store.remove(firstId)), false);
  assert.equal((await store.updateStatus(firstId, "done")), undefined);
  assert.deepEqual((await store.list()), [makeTask(secondId)]);
});

test("atualização e remoção permanecem isoladas entre instâncias", async () => {
  const first: TaskStore = new InMemoryTaskStore();
  const second: TaskStore = new InMemoryTaskStore();
  (await first.insert(makeTask()));
  (await second.insert(makeTask()));

  (await first.updateStatus(firstId, "done"));
  assert.deepEqual((await second.getById(firstId)), makeTask());
  (await first.remove(firstId));
  assert.deepEqual((await first.list()), []);
  assert.deepEqual((await second.list()), [makeTask()]);
});
