import assert from "node:assert/strict";
import { fork, spawn, type ChildProcess } from "node:child_process";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createRequire } from "node:module";
import { testDirectory } from "./test-directory.js";
import { fileURLToPath, pathToFileURL } from "node:url";
import { test, type TestContext } from "node:test";


const indexPath = fileURLToPath(new URL("../index.ts", import.meta.url));
const cliPath = fileURLToPath(new URL("../cli.ts", import.meta.url));
const tsxLoader = pathToFileURL(createRequire(import.meta.url).resolve("tsx")).href;
const missingId = "123e4567-e89b-42d3-a456-426614174000";

function closed(child: ChildProcess): Promise<number | null> {
  return new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", resolve);
  });
}

async function application(t: TestContext) {
  const child = fork(indexPath, ["--port", "0"], { execArgv: ["--import", "tsx"], silent: true, windowsHide: true,
    env: { ...process.env, OPSPILOT_DB: ":memory:", CHAT_MODE: "local" } });
  const exit = closed(child);
  let stderr = "";
  child.stderr?.on("data", chunk => { stderr += String(chunk); });
  child.stdout?.resume();
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await exit;
  });
  const port = await new Promise<number>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`Servidor não iniciou: ${stderr}`)), 10_000);
    child.on("message", function ready(message: unknown) {
      if (typeof message === "object" && message !== null && "event" in message && message.event === "ready" && "port" in message && typeof message.port === "number") {
        clearTimeout(timeout);
        child.off("message", ready);
        resolve(message.port);
      }
    });
    void exit.then(code => { clearTimeout(timeout); reject(new Error(`Servidor terminou (${code}): ${stderr}`)); }, reject);
  });
  return {
    url: `http://127.0.0.1:${port}`,
    async stop() {
      const timeout = setTimeout(() => child.kill(), 5_000);
      child.send("shutdown");
      try { assert.equal(await exit, 0, stderr); } finally { clearTimeout(timeout); }
    },
  };
}

async function command(args: string[], entry = cliPath, cwd?: string) {
  const child = spawn(process.execPath, ["--import", tsxLoader, entry, ...args], { windowsHide: true, cwd,
    env: { ...process.env, ...(entry === indexPath ? { OPSPILOT_DB: ":memory:", CHAT_MODE: "local" } : {}) } });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", chunk => { stdout += String(chunk); });
  child.stderr.on("data", chunk => { stderr += String(chunk); });
  const timeout = setTimeout(() => child.kill(), 10_000);
  try { return { code: await closed(child), stdout, stderr }; }
  finally { clearTimeout(timeout); }
}

async function cli(path: string, ...args: string[]) {
  return command([...args, "--data-file", path]);
}

function success(result: Awaited<ReturnType<typeof command>>) {
  assert.equal(result.code, 0, result.stderr);
  assert.equal(result.stderr, "");
  return JSON.parse(result.stdout);
}

test("CLI persiste sem servidor, mantém coleção própria e recupera o estado em novos processos", { timeout: 45_000 }, async t => {
  const dir = await testDirectory(t);
  const path = join(dir, "minhas tarefas.json");
  assert.deepEqual(success(await cli(path, "list")), []);
  await assert.rejects(access(path), { code: "ENOENT" });
  const task = success(await cli(path, "create", "--title", "  Comprar pão  "));
  const other = success(await cli(path, "create", "--title", "Outra tarefa"));
  assert.equal(task.title, "Comprar pão");
  assert.equal(task.status, "open");
  const done = { ...task, status: "done" };
  assert.deepEqual(success(await cli(path, "complete", task.id)), done);
  assert.deepEqual(success(await cli(path, "complete", task.id)), done);
  assert.deepEqual(success(await cli(path, "list", "--filter", "done")), [done]);
  assert.deepEqual(success(await cli(path, "list", "--filter", "open")), [other]);
  const app = await application(t);
  const get = async () => (await fetch(app.url + "/tasks", { signal: AbortSignal.timeout(5000) })).json();
  assert.deepEqual(await get(), []);
  const httpTask = await fetch(app.url + "/tasks", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: "Somente HTTP" }), signal: AbortSignal.timeout(5000),
  });
  assert.equal(httpTask.status, 201);
  assert.deepEqual(success(await cli(path, "list")), [done, other]);
  assert.deepEqual(success(await cli(path, "remove", task.id)), { id: task.id, removed: true });
  assert.equal((await get()).length, 1);
  await app.stop();
  const restarted = await application(t);
  assert.deepEqual(await (await fetch(restarted.url + "/tasks", { signal: AbortSignal.timeout(5000) })).json(), []);
  await restarted.stop();
  for (const args of [["remove", task.id], ["complete", missingId]]) {
    const result = await cli(path, ...args);
    assert.equal(result.code, 1);
    assert.equal(result.stdout, "");
    assert.equal(JSON.parse(result.stderr).error.code, "TASK_NOT_FOUND");
  }
  assert.deepEqual(success(await command(["list", "--data-file", "minhas tarefas.json"], cliPath, dir)), [other]);
  assert.deepEqual(JSON.parse(await readFile(path, "utf8")).tasks, [other]);
});

test("CLI separa argumentos inválidos de falhas de arquivo e não emite sucesso em erro", { timeout: 30_000 }, async t => {
  const dir = await testDirectory(t);
  const path = join(dir, "tasks.json");
  for (const args of [["create", "--title", " "], ["complete", "invalid"], ["list", "--filter", "invalid"], ["list", "--base-url", "http://127.0.0.1:3000"]]) {
    const result = await cli(path, ...args);
    assert.equal(result.code, 2);
    assert.equal(result.stdout, "");
    assert.equal(JSON.parse(result.stderr).error.code, "VALIDATION_ERROR");
  }
  await assert.rejects(access(path), { code: "ENOENT" });
  const raw = "{invalid";
  await writeFile(path, raw);
  let result = await cli(path, "create", "--title", "Não salvar");
  assert.equal(result.code, 1);
  assert.equal(result.stdout, "");
  assert.equal(JSON.parse(result.stderr).error.code, "STORAGE_FORMAT_ERROR");
  assert.equal(await readFile(path, "utf8"), raw);
  const directory = join(dir, "directory.json");
  await mkdir(directory);
  result = await cli(directory, "list");
  assert.equal(result.code, 1);
  assert.equal(result.stdout, "");
  assert.equal(JSON.parse(result.stderr).error.code, "STORAGE_READ_ERROR");
  result = await cli(join(path, "child.json"), "create", "--title", "Falha de escrita");
  assert.equal(result.code, 1);
  assert.equal(result.stdout, "");
  assert.equal(JSON.parse(result.stderr).error.code, "STORAGE_WRITE_ERROR");
  await writeFile(path + ".lock", "proprietário");
  result = await cli(path, "create", "--title", "Ocupado");
  assert.equal(result.code, 1);
  assert.equal(result.stdout, "");
  assert.equal(JSON.parse(result.stderr).error.code, "STORAGE_BUSY");
  assert.equal(await readFile(path + ".lock", "utf8"), "proprietário");
});

test("ponto de entrada informa porta inválida e ocupada sem manter processo aberto", { timeout: 15_000 }, async t => {
  const invalid = await command(["--port", "invalid"], indexPath);
  assert.equal(invalid.code, 2);
  assert.equal(invalid.stdout, "");
  const app = await application(t);
  const busy = await command(["--port", new URL(app.url).port], indexPath);
  assert.equal(busy.code, 1);
  assert.equal(busy.stdout, "");
  assert.match(busy.stderr, /porta .*já está em uso/);
  assert.match(busy.stderr, /npm run dev -- --port 3001/);
  assert.doesNotMatch(busy.stderr, /Error:|^\s+at /m);
  await app.stop();
});
