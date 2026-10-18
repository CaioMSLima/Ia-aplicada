import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test, type TestContext } from "node:test";
import { JsonTaskStore } from "../store/json-task-store.js";
import { testDirectory } from "./test-directory.js";

async function writer(t: TestContext, path: string, id: string) {
  const child = fork(fileURLToPath(new URL("./fixtures/lock-worker.ts", import.meta.url)), [path, id], {
    execArgv: ["--import", "tsx"], silent: true, windowsHide: true,
  });
  let stderr = "";
  child.stderr?.on("data", chunk => { stderr += String(chunk); });
  child.stdout?.resume();
  const exit = new Promise<number | null>((resolve, reject) => { child.once("close", resolve); child.once("error", reject); });
  const timeout = setTimeout(() => child.kill(), 10_000);
  const stop = async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await exit;
    clearTimeout(timeout);
  };
  t.after(stop);
  await new Promise<void>((resolve, reject) => {
    child.once("message", message => {
      if (typeof message === "object" && message && "event" in message && message.event === "locked") resolve();
      else reject(new Error("Evento inesperado"));
    });
    void exit.then(code => reject(new Error(`Escritor terminou (${code}): ${stderr}`)), reject);
  });
  return { stop, release: async () => { child.send("release"); assert.equal(await exit, 0, stderr); clearTimeout(timeout); } };
}

test("processos concorrentes recusam conflito sem perder alterações confirmadas", { timeout: 20_000 }, async t => {
  const dir = await testDirectory(t);
  const path = join(dir, "tasks.json");
  const store = new JsonTaskStore(path);
  const original = { id: randomUUID(), title: "Original", status: "open" as const };
  await store.insert(original);
  const id = randomUUID();
  const child = await writer(t, path, id);
  try {
    assert.deepEqual(await store.list(), [original]);
    await assert.rejects(store.remove(original.id), { code: "STORAGE_BUSY" });
    await child.release();
    assert.deepEqual(await store.list(), [original, { id, title: "Processo concorrente", status: "open" }]);
    assert.equal(await store.remove(original.id), true);
    assert.deepEqual((await store.list()).map(task => task.id), [id]);
  } finally { await child.stop(); }
});

test("interrupção antes da substituição preserva destino e lock órfão bloqueia escrita", { timeout: 20_000 }, async t => {
  const path = join(await testDirectory(t), "tasks.json");
  const store = new JsonTaskStore(path);
  const original = { id: randomUUID(), title: "Preservar", status: "open" as const };
  await store.insert(original);
  const before = await readFile(path, "utf8");
  const child = await writer(t, path, randomUUID());
  await child.stop();
  assert.equal(await readFile(path, "utf8"), before);
  assert.deepEqual(await store.list(), [original]);
  const lock = await readFile(path + ".lock", "utf8");
  await assert.rejects(store.remove(original.id), { code: "STORAGE_BUSY" });
  assert.equal(await readFile(path + ".lock", "utf8"), lock);
});
