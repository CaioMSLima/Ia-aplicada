import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { JSONRPCMessageSchema } from "@modelcontextprotocol/sdk/types.js";
import { SqliteOpsStore } from "../store/sqlite-ops-stores.js";

const cwd = process.cwd();
const entry = resolve("src/mcp/server.ts");
const env = (path: string) => Object.fromEntries(Object.entries({ ...process.env, OPSPILOT_DB: path })
  .filter((entry): entry is [string, string] => entry[1] !== undefined));

test("real stdio MCP discovers tools, recovers from errors and persists incidents", { timeout: 20000 }, async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "opspilot-mcp-"));
  const path = join(dir, "ops.db");
  const client = new Client({ name: "integration", version: "1" });
  const transport = new StdioClientTransport({ command: process.execPath,
    args: ["--import", "tsx", entry], cwd, env: env(path), stderr: "pipe" });
  let stderr = "";
  const errors: Error[] = [];
  transport.stderr?.on("data", chunk => { stderr += String(chunk); });
  t.after(async () => { await client.close(); await rm(dir, { recursive: true, force: true }); });
  await client.connect(transport);
  const previousError = transport.onerror;
  transport.onerror = error => { errors.push(error); previousError?.(error); };
  const previousMessage = transport.onmessage;
  let messages = 0;
  transport.onmessage = message => { JSONRPCMessageSchema.parse(message); messages++; previousMessage?.(message); };
  assert.deepEqual((await client.listTools()).tools.map(x => x.name).sort(), ["list_alerts", "open_incident", "resolve_incident"]);
  const bad = await client.callTool({ name: "resolve_incident", arguments: { id: "missing" } });
  assert.equal(bad.isError, true);
  const opened = await client.callTool({ name: "open_incident", arguments: {
    title: "Falha por MCP", service_id: "payments", severity: "high",
  } });
  const incident = JSON.parse((opened.content as { text: string }[])[0]!.text) as { id: string };
  await client.callTool({ name: "resolve_incident", arguments: { id: incident.id, summary: "Recuperado" } });
  await client.close();
  assert.ok(messages >= 4);
  assert.deepEqual(errors, [], stderr);
  const store = new SqliteOpsStore(path);
  try {
    assert.equal(store.listIncidents("resolved")[0]?.summary, "Recuperado");
  } finally { store.close(); }
});

/** Audit every complete stdout line, without a second protocol consumer. */
async function rawSession(command: string, args: string[], path: string) {
  const child = spawn(command, args, { cwd, env: env(path), stdio: "pipe" });
  let stdout = ""; let stderr = "";
  child.stdout.on("data", chunk => { stdout += String(chunk); });
  child.stderr.on("data", chunk => { stderr += String(chunk); });
  const timer = setTimeout(() => child.kill(), 10000);
  const closed = once(child, "close");
  try {
    const response = new Promise<void>((accept, reject) => {
      child.stdout.on("data", () => {
        if (stdout.includes("\n")) {
          try { JSONRPCMessageSchema.parse(JSON.parse(stdout.split("\n")[0]!)); accept(); }
          catch (error) { reject(error); }
        }
      });
      child.once("error", reject);
      child.once("close", () => reject(new Error("Server closed before initialization: " + stderr)));
    });
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {
      protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "audit", version: "1" },
    } }) + "\n");
    await response;
    child.stdin.end();
    const [code] = await closed;
    assert.equal(code, 0, stderr);
    for (const line of stdout.trim().split(/\r?\n/)) JSONRPCMessageSchema.parse(JSON.parse(line));
  } finally { clearTimeout(timer); if (child.exitCode === null) child.kill(); }
}

test("stdio stdout is protocol only and EOF exits cleanly", { timeout: 15000 }, async () => {
  await rawSession(process.execPath, ["--import", "tsx", entry], ":memory:");
});

test("npm --silent starts MCP without stdout banners", { timeout: 15000 }, async () => {
  if (process.platform === "win32") {
    await rawSession(process.env.ComSpec ?? "cmd.exe", ["/d", "/s", "/c", "npm run --silent mcp"], ":memory:");
  } else await rawSession("npm", ["run", "--silent", "mcp"], ":memory:");
});

test("startup failure exits nonzero with diagnostics only on stderr", { timeout: 15000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), "opspilot-mcp-fail-"));
  const child = spawn(process.execPath, ["--import", "tsx", entry], { cwd, env: env(dir), stdio: "pipe" });
  let stdout = ""; let stderr = "";
  child.stdout.on("data", chunk => { stdout += String(chunk); });
  child.stderr.on("data", chunk => { stderr += String(chunk); });
  const timer = setTimeout(() => child.kill(), 10000);
  try {
    const [code] = await once(child, "close");
    assert.notEqual(code, 0);
    assert.equal(stdout, "");
    assert.match(stderr, /OpsPilot MCP:/);
  } finally { clearTimeout(timer); child.stdin.destroy(); await rm(dir, { recursive: true, force: true }); }
});
