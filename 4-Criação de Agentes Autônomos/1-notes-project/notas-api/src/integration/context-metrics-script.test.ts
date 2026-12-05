import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { testDirectory } from "./test-directory.js";

const root = fileURLToPath(new URL("../../", import.meta.url));
const bash = process.platform === "win32" && existsSync("C:/Program Files/Git/bin/bash.exe") ? "C:/Program Files/Git/bin/bash.exe" : "bash";
const ready = spawnSync(bash, ["-c", "command -v node && command -v curl && command -v mktemp"], { timeout: 10_000, windowsHide: true });
const skip = ready.status === 0 ? false : "Bash/curl/Node indisponíveis; cobertura do script requer ambiente compatível.";

async function run(url: string, tmp: string, extra: Record<string, string> = {}) {
  return new Promise<{ code: number | null; stdout: string; stderr: string }>((resolve, reject) => {
    const child = spawn(bash, ["scripts/conversa-longa.sh"], { cwd: root, windowsHide: true,
      env: { ...process.env, CHAT_URL: url, CHAT_USER_ID: "test-user", CHAT_TURNS: "3", TMPDIR: tmp.replaceAll("\\", "/"), ...extra } });
    let stdout = "", stderr = "";
    const timer = setTimeout(() => { child.kill(); reject(new Error("Script excedeu prazo do teste.")); }, 25_000);
    child.stdout.on("data", chunk => { stdout += chunk; }); child.stderr.on("data", chunk => { stderr += chunk; });
    child.once("error", error => { clearTimeout(timer); reject(error); });
    child.once("close", code => { clearTimeout(timer); resolve({ code, stdout, stderr }); });
  });
}
const uuid = "11111111-1111-4111-8111-111111111111";
test("script imprime usage por turno, reutiliza conversa e limpa temporários", { skip }, async t => {
  const tmp = await testDirectory(t);
  const bodies: Record<string, unknown>[] = [];
  const server = createServer(async (req, res) => {
    let body = ""; for await (const chunk of req) body += chunk;
    bodies.push(JSON.parse(body));
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ conversationId: uuid, metrics: { promptTokens: [100, null, 0][bodies.length - 1] } }));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
  const address = server.address(); assert.ok(address && typeof address !== "string");
  const result = await run(`http://127.0.0.1:${address.port}/chat`, tmp);
  assert.equal(result.code, 0, result.stderr);
  assert.equal(result.stdout.replaceAll("\r", ""), "turno=1 promptTokens=100\nturno=2 promptTokens=indisponivel\nturno=3 promptTokens=0\n");
  assert.equal(bodies[0].conversationId, undefined);
  assert.equal(bodies[1].conversationId, uuid); assert.equal(bodies[2].conversationId, uuid);
  assert.equal(bodies[0].userId, "test-user");
  assert.deepEqual(await readdir(tmp), []);
});

test("script encerra na primeira falha sem payload bruto ou métricas fictícias", { skip }, async t => {
  for (const scenario of ["http", "json", "missing", "type", "uuid", "changed", "connection", "config"] as const) {
    await t.test(scenario, async sub => {
      const tmp = await testDirectory(sub); let calls = 0;
      const server = createServer((_req, res) => {
        calls++;
        if (scenario === "http") { res.writeHead(500); res.end("segredo-upstream"); }
        else if (scenario === "json") res.end("segredo-upstream{");
        else res.end(JSON.stringify({ conversationId: scenario === "uuid" ? "bad" : scenario === "changed" && calls > 1
          ? "22222222-2222-4222-8222-222222222222" : uuid,
          metrics: scenario === "missing" ? {} : { promptTokens: scenario === "type" ? "10" : 10 } }));
      });
      await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
      sub.after(() => new Promise<void>(resolve => server.close(() => resolve())));
      const address = server.address(); assert.ok(address && typeof address !== "string");
      const url = `http://127.0.0.1:${address.port}/chat`;
      if (scenario === "connection") await new Promise<void>(resolve => server.close(() => resolve()));
      const result = await run(url, tmp, scenario === "config" ? { CHAT_TURNS: "1+1" } : {});
      assert.notEqual(result.code, 0);
      assert.ok(result.stderr.trim()); assert.ok(!result.stderr.includes("segredo-upstream"));
      assert.equal(calls, scenario === "config" || scenario === "connection" ? 0 : scenario === "changed" ? 2 : 1);
      assert.equal(result.stdout, scenario === "changed" ? "turno=1 promptTokens=10\n" : "");
      assert.deepEqual(await readdir(tmp), []);
    });
  }
});
