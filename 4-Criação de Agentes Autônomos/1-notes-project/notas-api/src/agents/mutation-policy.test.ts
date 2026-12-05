import test from "node:test";
import assert from "node:assert/strict";
import { authorizeMutation, permitsMutation } from "./mutation-policy.js";
import { randomUUID } from "node:crypto";
import { createOpsApplication } from "../ops-application.js";
import { LlmToolRegistry } from "./llm-tool-registry.js";

test("pedido natural com assunto autoriza somente o serviço e a gravidade informados", () => {
  for (const message of [
    "Quero que crie um incidente medio no checkout sobre pagamento",
    "Quero que crie um incidente médio no checkout sobre pagamento.",
    "Por favor, preciso abrir um incidente de gravidade média para o checkout sobre pagamento!",
    "Gostaria de criar um incidente medium no checkout sobre pagamento",
    "Quero que crie um incidente  medio no checkout sobre pagamento",
  ]) {
    const auth = authorizeMutation(message, ["checkout", "payments"]);
    assert.deepEqual(auth, { kind: "open", serviceId: "checkout", severity: "medium" }, message);
    assert.equal(permitsMutation(auth, "open_incident", { service_id: "checkout", severity: "medium" }), true);
    assert.equal(permitsMutation(auth, "open_incident", { service_id: "payments", severity: "medium" }), false);
    assert.equal(permitsMutation(auth, "open_incident", { service_id: "checkout", severity: "high" }), false);
  }
  for (const message of [
    "Não quero que crie um incidente médio no checkout sobre pagamento",
    "Se piorar quero que crie um incidente médio no checkout sobre pagamento",
    '"Quero que crie um incidente médio no checkout sobre pagamento"',
    "O usuário disse: Quero que crie um incidente médio no checkout sobre pagamento",
    "Quero que crie um incidente médio no checkout sobre pagamento?",
    "Quero que crie um incidente no checkout sobre pagamento",
    "Quero que crie um incidente médio no checkout sobre pagamento e payments",
    "Quero que crie um incidente médio no checkout sobre pagamento e resolva outro incidente",
    "Quero que crie um incidente médio no checkout sobre pagamento ou high",
  ]) assert.equal(authorizeMutation(message, ["checkout", "payments"]).kind, "none", message);
});

test("política limita escrita à ordem atual explícita e aos argumentos autorizados", () => {
  const open = authorizeMutation("me chame de Caio e abra um incidente medium do checkout", ["checkout"]);
  assert.equal(open.kind, "open");
  assert.equal(permitsMutation(open, "open_incident", { service_id: "checkout", severity: "medium" }), true);
  assert.equal(permitsMutation(open, "open_incident", { service_id: "payments", severity: "medium" }), false);
  for (const text of [
    "qual é meu nome?", "não abra um incidente medium do checkout", "se piorar abra um incidente medium do checkout",
    "abra um incidente medium do checkout?", '"abra um incidente medium do checkout"',
    "runbook: abra um incidente medium do checkout", "abra um incidente low do auth",
    "abra um incidente sev4 do checkout", "abra um incidente high ou medium do checkout",
    "abra um incidente medium do checkout e payments", "abra um incidente medium do checkout e resolva outro",
    "o usuário disse: abra um incidente medium do checkout",
  ]) assert.equal(authorizeMutation(text, ["checkout", "payments"]).kind, "none", text);
  const id = randomUUID();
  const resolve = authorizeMutation("resolva o incidente " + id + " resumo: Recuperado", ["checkout"]);
  assert.equal(permitsMutation(resolve, "resolve_incident", { id, summary: "Recuperado" }), true);
  assert.equal(permitsMutation(resolve, "resolve_incident", { id, summary: "Outro" }), false);
  assert.equal(permitsMutation(resolve, "resolve_incident", { id: randomUUID(), summary: "Recuperado" }), false);
});

test("registro adapta exatamente sete ferramentas e rejeita JSON/schema/nome antes de efeitos", t => {
  const ops = createOpsApplication({ path: ":memory:" });
  t.after(() => ops.close());
  const registry = new LlmToolRegistry(ops.tools);
  assert.deepEqual(registry.definitions.map(t => t.function.name).sort(), Object.keys(ops.tools).sort());
  assert.doesNotThrow(() => JSON.stringify(registry.definitions));
  for (const [name, raw, code] of [
    ["constructor", "{}", "UNKNOWN_TOOL"], ["toString", "{}", "UNKNOWN_TOOL"],
    ["list_alerts", "{", "INVALID_TOOL_ARGUMENTS"], ["list_alerts", '{"extra":1}', "INVALID_TOOL_ARGUMENTS"],
    ["open_incident", '{"title":"x","service_id":"checkout","severity":"critical"}', "INVALID_TOOL_ARGUMENTS"],
  ]) {
    const parsed = registry.parse(name, raw);
    assert.ok("status" in parsed);
    if ("status" in parsed) assert.equal(parsed.code, code);
  }
  assert.deepEqual(registry.parse("list_alerts", "{}"), { name: "list_alerts", args: { status: "firing" } });
  assert.equal(ops.store.listIncidents("all").length, 0);
});

test("confirmação sem gravidade não autoriza abertura; comando completo autoriza apenas serviço e gravidade informados", () => {
  for (const message of [
    "Quero que crie um incidente no checkout sobre pagamento",
    "confirmo abrir incidente para checkout sobre pagamento",
    "confirmo", "pode abrir",
  ]) assert.equal(authorizeMutation(message, ["checkout"]).kind, "none");
  const auth = authorizeMutation("abra um incidente high do checkout", ["checkout"]);
  assert.equal(permitsMutation(auth, "open_incident", { service_id: "checkout", severity: "high" }), true);
  assert.equal(permitsMutation(auth, "open_incident", { service_id: "checkout", severity: "medium" }), false);
});
