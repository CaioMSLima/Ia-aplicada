import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { request } from "node:http";
import { test, type TestContext } from "node:test";
import { taskSchema } from "../domain/task.js";
import { TaskService } from "../service/task-service.js";
import { InMemoryTaskStore } from "../store/in-memory-task-store.js";
import { createTaskServer, closeServer } from "./server.js";
import { MAX_BODY_BYTES } from "./body.js";

test("HTTP aguarda a remoção assíncrona e não confirma uma gravação rejeitada", async t => {
  let enter!: () => void;
  const entered = new Promise<void>(resolve => { enter = resolve; });
  let rejectWrite!: (error: Error) => void;
  const write = new Promise<boolean>((_resolve, reject) => { rejectWrite = reject; });
  class DelayedStore extends InMemoryTaskStore {
    override async remove(): Promise<boolean> { enter(); return write; }
  }
  const { send } = await fixture(t, new TaskService(new DelayedStore(), randomUUID));
  let responded = false;
  const response = send(`/tasks/${randomUUID()}`, { method: "DELETE" }).then(res => { responded = true; return res; });
  await entered;
  assert.equal(responded, false);
  rejectWrite(new Error("Falha de escrita simulada"));
  assert.equal((await response).status, 500);
});

async function fixture(t: TestContext, service = new TaskService(new InMemoryTaskStore(), randomUUID)) {
  const server = createTaskServer(service);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => closeServer(server));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const base = `http://127.0.0.1:${address.port}`;
  const send = (path: string, init?: RequestInit) => fetch(base + path, { ...init, signal: AbortSignal.timeout(5000) });
  const create = async (title = "Tarefa") => {
    const res = await send("/tasks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title }) });
    assert.equal(res.status, 201);
    assert.match(res.headers.get("content-type") ?? "", /application\/json/);
    return taskSchema.parse(await res.json());
  };
  return { base, send, create, service };
}

test("HTTP cria e filtra, conclui idempotentemente e remove preservando outras tarefas", async (t) => {
  const { send, create } = await fixture(t);
  const first = await create("  Comprar pão  ");
  const other = await create("Comprar pão");
  assert.equal(first.title, "Comprar pão");
  assert.equal(first.status, "open");
  assert.notEqual(first.id, other.id);
  assert.deepEqual(await (await send("/tasks?filter=done")).json(), []);
  for (let repeat = 0; repeat < 2; repeat++) {
    const res = await send(`/tasks/${first.id}/complete`, { method: "PATCH" });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ...first, status: "done" });
  }
  assert.deepEqual(await (await send("/tasks?filter=open")).json(), [other]);
  assert.deepEqual(await (await send("/tasks?filter=done")).json(), [{ ...first, status: "done" }]);
  assert.deepEqual(await (await send("/tasks")).json(), await (await send("/tasks?filter=all")).json());
  const removed = await send(`/tasks/${first.id}`, { method: "DELETE" });
  assert.equal(removed.status, 204);
  assert.equal(await removed.text(), "");
  assert.equal((await send(`/tasks/${first.id}`, { method: "DELETE" })).status, 404);
  assert.equal((await send(`/tasks/${first.id}/complete`, { method: "PATCH" })).status, 404);
  assert.deepEqual(await (await send("/tasks")).json(), [other]);
  assert.equal((await send(`/tasks/${other.id}`, { method: "DELETE" })).status, 204);
  assert.deepEqual(await (await send("/tasks")).json(), []);
});

test("HTTP rejeita entradas e consultas inválidas sem mutação", async (t) => {
  const { send, create } = await fixture(t);
  const original = await create();
  for (const body of ["{", "", "null", "[]", "{}", '{"title":1}', '{"title":" "}', JSON.stringify({ title: "a".repeat(121) }), '{"title":"Ok","status":"done"}']) {
    const res = await send("/tasks", { method: "POST", headers: { "Content-Type": "application/json" }, body });
    assert.equal(res.status, 400, body);
    assert.ok((await res.json()).error.message);
  }
  for (const path of ["/tasks?filter=", "/tasks?filter=bad", "/tasks?filter=open&filter=done", "/tasks?extra=1"]) {
    assert.equal((await send(path)).status, 400, path);
  }
  assert.equal((await send("/tasks", { method: "POST", body: '{"title":"Ok"}' })).status, 415);
  assert.equal((await send("/tasks/bad/complete", { method: "PATCH" })).status, 400);
  assert.equal((await send("/tasks/%XX", { method: "DELETE" })).status, 400);
  assert.equal((await send(`/tasks/${original.id}`, { method: "DELETE", body: "unexpected" })).status, 400);
  assert.equal((await send(`/tasks/${original.id}/complete?filter=all`, { method: "PATCH" })).status, 400);
  assert.deepEqual(await (await send("/tasks")).json(), [original]);
});

test("HTTP informa 404 distintos e 405 com métodos permitidos", async (t) => {
  const { send } = await fixture(t);
  const missing = randomUUID();
  const route = await send("/other");
  assert.equal(route.status, 404);
  assert.equal((await route.json()).error.code, "ROUTE_NOT_FOUND");
  const task = await send(`/tasks/${missing}`, { method: "DELETE" });
  assert.equal(task.status, 404);
  assert.equal((await task.json()).error.code, "TASK_NOT_FOUND");
  for (const [path, method, allow] of [["/tasks", "DELETE", "GET, POST"], [`/tasks/${missing}`, "GET", "DELETE"], [`/tasks/${missing}/complete`, "POST", "PATCH"]]) {
    const res = await send(path!, { method });
    assert.equal(res.status, 405);
    assert.equal(res.headers.get("allow"), allow);
  }
});

test("HTTP limita corpo em bytes incluindo requisição fragmentada", async (t) => {
  const { base, send } = await fixture(t);
  const res = await send("/tasks", { method: "POST", headers: { "Content-Type": "application/json" }, body: "x".repeat(MAX_BODY_BYTES + 1) });
  assert.equal(res.status, 413);
  const status = await new Promise<number | undefined>((resolve, reject) => {
    const req = request(base + "/tasks", { method: "POST", headers: { "Content-Type": "application/json" } }, (response) => {
      response.resume();
      response.on("end", () => resolve(response.statusCode));
    });
    req.on("error", reject);
    req.setTimeout(5000, () => req.destroy(new Error("Tempo excedido no teste de corpo.")));
    req.write(Buffer.alloc(MAX_BODY_BYTES, "x"));
    req.end("x");
  });
  assert.equal(status, 413);
  assert.deepEqual(await (await send("/tasks")).json(), []);
});

test("HTTP oculta detalhes de falhas inesperadas", async (t) => {
  class FailingService extends TaskService {
    override list(): never { throw new Error("segredo interno de teste"); }
  }
  const { send } = await fixture(t, new FailingService(new InMemoryTaskStore(), randomUUID));
  const res = await send("/tasks");
  assert.equal(res.status, 500);
  assert.deepEqual(await res.json(), { error: { code: "INTERNAL_ERROR", message: "Erro interno do servidor." } });
});
