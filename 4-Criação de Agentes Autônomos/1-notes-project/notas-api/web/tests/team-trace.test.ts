import test from "node:test";
import assert from "node:assert/strict";
import { normalizeTrace, labels } from "../src/api/trace.ts";
import { ApiClient } from "../src/api/client.ts";
const requestId = "11111111-1111-4111-8111-111111111111";
const at = "2026-11-08T12:00:00.000Z";
const handoff = { type: "handoff", node: "supervisor", from: "supervisor", to: "analista", brief: "Consultar fatos." };
test("Handoff inline é reconhecido com destino e objetivo, sem perder eventos antigos", () => {
  const events = normalizeTrace([handoff, { type: "answer", node: "resposta", content: "Concluído." }]);
  assert.equal(events[0].type, "handoff"); assert.equal(labels[events[0].type], "Handoff");
  assert.equal(events[0].fields.to, "analista");
  assert.equal(events[1].type, "answer");
  assert.throws(() => normalizeTrace([{ ...handoff, to: "admin" }]));
  assert.throws(() => normalizeTrace([{ ...handoff, node: "executor" }]));
});
test("cliente lê snapshots v1/v2/v3 e preserva Handoff ocultado no v3", async () => {
  for (const schemaVersion of [1, 2, 3]) {
    const event = schemaVersion === 3 ? { type: "handoff", node: "supervisor", payload: { from: "supervisor", to: "analista", brief: null } }
      : { type: "answer", node: "resposta", payload: { content: null } };
    const client = new ApiClient("https://api.test/", async () => Response.json({
      request: { requestId, schemaVersion }, trace: [{ ...event, seq: 1, occurredAt: at, redacted: true, redactionReason: "policy" }],
    }));
    const events = await client.trace(requestId);
    assert.equal(events[0].redacted, true);
    assert.equal(events[0].fields[schemaVersion === 3 ? "brief" : "content"], null);
  }
});
