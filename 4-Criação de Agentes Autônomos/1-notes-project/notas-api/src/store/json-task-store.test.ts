import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { access, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { StorageFormatError, TaskNotFoundError, ValidationError } from "../domain/errors.js";
import type { Task } from "../domain/task.js";
import { testDirectory } from "../integration/test-directory.js";
import { TaskService } from "../service/task-service.js";
import { JsonTaskStore } from "./json-task-store.js";
import { taskFileIO, type TaskFileIO } from "./task-file.js";
import { validateTaskDocument } from "./task-file-schema.js";

const task: Task = { id: "123e4567-e89b-42d3-a456-426614174000", title: "Comprar pão", status: "open" };

test("schema de arquivo rejeita versões, campos extras, duplicatas e normalização silenciosa", () => {
  const valid = { version: 1, tasks: [task] };
  assert.deepEqual(validateTaskDocument(valid), valid);
  assert.deepEqual(validateTaskDocument({ version: 1, tasks: [] }).tasks, []);
  for (const input of [{ ...valid, extra: 1 }, { ...valid, version: 2 }, { version: 1, tasks: [task, task] },
    ...[{ id: "bad" }, { status: "invalid" }, { title: " Título " }, { title: "" }, { title: "😀".repeat(61) }, { extra: true }].map(change => ({ version: 1, tasks: [{ ...task, ...change }] }))]) {
    assert.throws(() => validateTaskDocument(input), StorageFormatError);
  }
});

test("store não cria arquivo ao listar e recupera inserções em novas instâncias", async t => {
  const dir = await testDirectory(t);
  const path = join(dir, "novo", "tasks.json");
  const store = new JsonTaskStore(path);
  assert.deepEqual(await store.list(), []);
  await assert.rejects(access(join(dir, "novo")), { code: "ENOENT" });
  assert.equal(await store.insert(task), true);
  const duplicateTitle = { ...task, id: randomUUID() };
  assert.equal(await store.insert(duplicateTitle), true);
  assert.equal(await store.insert({ ...task, title: "Colisão" }), false);
  const second = new JsonTaskStore(path);
  const listed = await second.list();
  assert.deepEqual(listed, [task, duplicateTitle]);
  listed[0]!.title = "Tentativa externa";
  assert.deepEqual(await store.getById(task.id), task);
  assert.deepEqual(JSON.parse(await readFile(path, "utf8")), { version: 1, tasks: [task, duplicateTitle] });
  assert.deepEqual(await readdir(join(dir, "novo")), ["tasks.json"]);
});

test("conclusão e remoção persistem e operações sem mudança não regravam", async t => {
  const path = join(await testDirectory(t), "tasks.json");
  let writes = 0;
  const io: TaskFileIO = { ...taskFileIO, rename: async (from, to) => { writes++; await taskFileIO.rename(from, to); } };
  const store = new JsonTaskStore(path, io);
  const other = { ...task, id: randomUUID() };
  await store.insert(task);
  await store.insert(other);
  assert.deepEqual(await store.updateStatus(task.id, "done"), { ...task, status: "done" });
  const priorWrites = writes;
  await store.updateStatus(task.id, "done");
  assert.equal(await store.updateStatus(randomUUID(), "done"), undefined);
  assert.equal(await store.remove(randomUUID()), false);
  assert.equal(writes, priorWrites);
  assert.deepEqual(await new JsonTaskStore(path).getById(task.id), { ...task, status: "done" });
  assert.equal(await store.remove(task.id), true);
  assert.equal(await store.remove(task.id), false);
  assert.deepEqual(await new JsonTaskStore(path).list(), [other]);
  assert.equal(await store.remove(other.id), true);
  assert.deepEqual(await new JsonTaskStore(path).list(), []);
});

test("arquivo inválido não é sobrescrito e falhas de leitura não viram coleção vazia", async t => {
  const path = join(await testDirectory(t), "tasks.json");
  const store = new JsonTaskStore(path);
  for (const raw of ["", "{", "[]", '{"version":2,"tasks":[]}', JSON.stringify({ version: 1, tasks: [task, task] })]) {
    await writeFile(path, raw);
    await assert.rejects(store.list(), { code: "STORAGE_FORMAT_ERROR" });
    await assert.rejects(store.insert(task), { code: "STORAGE_FORMAT_ERROR" });
    assert.equal(await readFile(path, "utf8"), raw);
  }
  const denied = new JsonTaskStore(path, { ...taskFileIO, read: async () => { throw Object.assign(new Error(), { code: "EACCES" }); } });
  await assert.rejects(denied.list(), { code: "STORAGE_READ_ERROR" });
  const directory = join(await testDirectory(t), "directory.json");
  await mkdir(directory);
  await assert.rejects(new JsonTaskStore(directory).list(), { code: "STORAGE_READ_ERROR" });
});

for (const stage of ["open", "write", "sync", "rename"] as const) {
  test(`falha ao ${stage} preserva o destino e limpa temporário e lock próprios`, async t => {
    const dir = await testDirectory(t);
    const path = join(dir, "tasks.json");
    await new JsonTaskStore(path).insert(task);
    const before = await readFile(path, "utf8");
    const fail = () => { throw new Error("falha injetada"); };
    const io: TaskFileIO = {
      ...taskFileIO,
      openExclusive: async name => {
        if (stage === "open" && name.endsWith(".tmp")) fail();
        const handle = await taskFileIO.openExclusive(name);
        if (!name.endsWith(".tmp")) return handle;
        return {
          writeFile: async data => { if (stage === "write") fail(); await handle.writeFile(data); },
          sync: async () => { if (stage === "sync") fail(); await handle.sync(); },
          close: () => handle.close(),
        };
      },
      rename: async (from, to) => { if (stage === "rename") fail(); await taskFileIO.rename(from, to); },
    };
    await assert.rejects(new JsonTaskStore(path, io).updateStatus(task.id, "done"), { code: "STORAGE_WRITE_ERROR" });
    assert.equal(await readFile(path, "utf8"), before);
    assert.deepEqual(await readdir(dir), ["tasks.json"]);
  });
}

test("lock existente é preservado e inválidos no service não alteram os dados", async t => {
  const dir = await testDirectory(t);
  const path = join(dir, "tasks.json");
  const store = new JsonTaskStore(path);
  const service = new TaskService(store, randomUUID);
  const first = await service.create({ title: "  Primeira  " });
  const other = await service.create({ title: "Outra" });
  await service.complete(first.id);
  assert.deepEqual(await service.list({ filter: "open" }), [other]);
  assert.deepEqual(await service.list({ filter: "done" }), [{ ...first, status: "done" }]);
  const before = await readFile(path, "utf8");
  await assert.rejects(service.create({ title: " " }), ValidationError);
  await assert.rejects(service.remove(randomUUID()), TaskNotFoundError);
  assert.equal(await readFile(path, "utf8"), before);
  await writeFile(path + ".lock", "outro proprietário");
  await assert.rejects(service.remove(first.id), { code: "STORAGE_BUSY" });
  assert.equal(await readFile(path + ".lock", "utf8"), "outro proprietário");
  assert.equal(await readFile(path, "utf8"), before);
});
