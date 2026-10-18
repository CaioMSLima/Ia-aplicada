import assert from "node:assert/strict";
import { createServer, type RequestListener } from "node:http";
import { test, type TestContext } from "node:test";
import { closeServer } from "../http/server.js";
import { TaskClient, TaskClientError } from "./task-client.js";

const task = { id: "123e4567-e89b-42d3-a456-426614174000", title: "Comprar pão", status: "open" };

async function fixture(t: TestContext, handler: RequestListener) {
  const server = createServer(handler);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(async () => { if (server.listening) await closeServer(server); });
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  return { server, url: `http://127.0.0.1:${address.port}` };
}

test("cliente envia métodos, caminhos e JSON corretos e aceita DELETE 204", async t => {
  const requests: { method: string | undefined; path: string | undefined; body: string }[] = [];
  const { url } = await fixture(t, (req, res) => {
    let body = "";
    req.on("data", chunk => { body += String(chunk); });
    req.on("end", () => {
      requests.push({ method: req.method, path: req.url, body });
      res.setHeader("Content-Type", "application/json");
      if (req.method === "DELETE") { res.writeHead(204).end(); return; }
      res.statusCode = req.method === "POST" ? 201 : 200;
      res.end(JSON.stringify(req.method === "GET" ? [task] : { ...task, status: req.method === "PATCH" ? "done" : "open" }));
    });
  });
  const client = new TaskClient(url);
  assert.deepEqual(await client.create(task.title), task);
  assert.deepEqual(await client.list("open"), [task]);
  assert.equal((await client.complete(task.id)).status, "done");
  assert.equal(await client.remove(task.id), undefined);
  assert.deepEqual(requests, [
    { method: "POST", path: "/tasks", body: JSON.stringify({ title: task.title }) },
    { method: "GET", path: "/tasks?filter=open", body: "" },
    { method: "PATCH", path: `/tasks/${task.id}/complete`, body: "" },
    { method: "DELETE", path: `/tasks/${task.id}`, body: "" },
  ]);
});

test("cliente distingue erro de domínio de respostas inválidas", async t => {
  let status = 404;
  let contentType = "application/json";
  let body = JSON.stringify({ error: { code: "TASK_NOT_FOUND", message: "Tarefa não encontrada." } });
  const { url } = await fixture(t, (_req, res) => { res.writeHead(status, { "Content-Type": contentType }).end(body); });
  const client = new TaskClient(url);
  await assert.rejects(client.complete(task.id), { code: "TASK_NOT_FOUND", message: "Tarefa não encontrada." });
  for (const example of [
    { status: 200, contentType: "application/json", body: "not json" },
    { status: 200, contentType: "text/plain", body: "[]" },
    { status: 200, contentType: "application/json", body: '[{"id":"bad"}]' },
    { status: 201, contentType: "application/json", body: "[]" },
    { status: 500, contentType: "application/json", body: '{"error":"internal"}' },
  ]) {
    ({ status, contentType, body } = example);
    await assert.rejects(client.list("all"), { code: "INVALID_RESPONSE" });
  }
});

test("cliente limita espera e informa servidor indisponível sem criar armazenamento", async t => {
  const { server, url } = await fixture(t, () => {});
  await assert.rejects(new TaskClient(url, 100).list("all"), (error: unknown) =>
    error instanceof TaskClientError && error.code === "COMMUNICATION_ERROR");
  await closeServer(server);
  await assert.rejects(new TaskClient(url).list("all"), { code: "COMMUNICATION_ERROR" });
});
