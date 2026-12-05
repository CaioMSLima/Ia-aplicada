import { test } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createOpsMcpService } from "./service.js";
import { SqliteOpsStore } from "../store/sqlite-ops-stores.js";
import { createOpsApplication } from "../ops-application.js";

test("MCP shares discovery schemas and operational contracts", async (t) => {
  const app = createOpsMcpService({ path: ":memory:" });
  const reference = createOpsApplication({ path: ":memory:" });
  const client = new Client({ name: "test", version: "1" });
  t.after(async () => { await client.close(); await app.close(); reference.close(); });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await app.server.connect(b);
  await client.connect(a);
  assert.equal(client.getServerVersion()?.name, "opspilot");
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(x => x.name).sort(), ["list_alerts", "open_incident", "resolve_incident"]);
  for (const tool of tools) {
    const local = reference.tools[tool.name as "list_alerts" | "open_incident" | "resolve_incident"];
    assert.equal(tool.description, local.description);
    assert.equal(tool.inputSchema.additionalProperties, false);
    for (const property of Object.values(tool.inputSchema.properties ?? {})) {
      assert.ok((property as { description?: string }).description);
    }
  }
  const openSchema = tools.find(x => x.name === "open_incident")!.inputSchema;
  assert.deepEqual(openSchema.required, ["title", "service_id", "severity"]);
  assert.deepEqual((openSchema.properties!.severity as { enum: string[] }).enum, ["high", "medium", "low"]);
  assert.equal((tools[0]!.inputSchema.properties!.status as { default: string }).default, "firing");
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const result = await client.callTool({ name, arguments: args });
    const content = result.content as { type: string; text: string }[];
    return { result, data: JSON.parse(content[0]!.text) };
  };
  for (const [status, count] of [[undefined, 3], ["firing", 3], ["resolved", 3], ["all", 6]] as const) {
    assert.equal((await call("list_alerts", status ? { status } : {})).data.length, count);
  }
  const { data: incident } = await call("open_incident", { title: "  Falha  ", service_id: " checkout ", severity: "medium" });
  assert.equal(incident.title, "Falha");
  assert.equal(incident.status, "open");
  const resolved = (await call("resolve_incident", { id: incident.id, summary: "Recuperado" })).data;
  assert.equal(resolved.status, "resolved");
  assert.equal(resolved.summary, "Recuperado");
  assert.deepEqual((await call("resolve_incident", { id: incident.id, summary: null })).data, resolved);
  for (const summary of [undefined, null]) {
    const next = (await call("open_incident", { title: "Falha", service_id: "payments", severity: "high" })).data;
    assert.equal((await call("resolve_incident", { id: next.id, ...(summary === null ? { summary } : {}) })).data.summary, null);
  }
  for (const [name, args] of [
    ["list_alerts", { status: "invalid" }], ["list_alerts", { extra: true }],
    ["open_incident", { title: "x", service_id: "checkout", severity: "critical" }],
    ["open_incident", {}], ["resolve_incident", { id: 1 }],
  ] as const) {
    const result = await client.callTool({ name, arguments: args });
    assert.equal(result.isError, true);
  }
  assert.equal((await call("open_incident", { title: "x", service_id: "missing", severity: "high" })).data.error.code, "SERVICE_NOT_FOUND");
  assert.equal((await call("resolve_incident", { id: "missing" })).data.error.code, "INCIDENT_NOT_FOUND");
  assert.equal((await call("list_alerts")).data.length, 3);
  assert.equal((await client.listTools()).tools.length, 3);
});

test("MCP closes store once on remote close and repeated local close", async () => {
  const store = new SqliteOpsStore(":memory:");
  let closes = 0;
  const original = store.close.bind(store);
  store.close = () => { closes++; original(); };
  const app = createOpsMcpService({ store });
  const client = new Client({ name: "test", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await app.server.connect(b); await client.connect(a);
  await client.close(); await Promise.all([app.close(), app.close()]);
  assert.equal(closes, 1);
});

test("MCP conceals unexpected handler errors and closes after connection failure", async () => {
  const store = new SqliteOpsStore(":memory:");
  store.listAlerts = () => { throw new Error("secret SQL"); };
  const app = createOpsMcpService({ store });
  const client = new Client({ name: "test", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  try {
    await app.server.connect(b); await client.connect(a);
    const result = await client.callTool({ name: "list_alerts", arguments: {} });
    assert.equal(result.isError, true);
    assert.ok(!JSON.stringify(result).includes("secret SQL"));
  } finally { await client.close(); await app.close(); }
  const failed = createOpsMcpService({ path: ":memory:" });
  const [, transport] = InMemoryTransport.createLinkedPair();
  transport.start = async () => { throw new Error("connect failed"); };
  await assert.rejects(failed.server.connect(transport));
  await failed.close(); await failed.close();
});
