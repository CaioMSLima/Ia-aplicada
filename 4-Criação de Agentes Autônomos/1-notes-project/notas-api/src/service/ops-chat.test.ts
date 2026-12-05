import test from "node:test";
import assert from "node:assert/strict";
import { createOpsApplication } from "../ops-application.js";
import { OpsChat } from "./ops-chat.js";

test("resposta de incidentes abertos segue o modelo com registros completos e resumo fiel", t => {
  const app = createOpsApplication({ path: ":memory:" });
  t.after(() => app.close());
  const chat = new OpsChat(app.tools);
  const first = app.service.openIncident({ title: "p99 do checkout passou de 2 segundos", service_id: "checkout", severity: "medium" });
  const second = app.service.openIncident({ title: "Erros de checkout", service_id: "checkout", severity: "high" });
  const response = chat.respond({ message: "quais incidentes estão abertos?" });
  assert.equal(response.action, "list_incidents");
  assert.match(response.answer, /Existem \*\*2 incidentes abertos\*\*/);
  for (const row of [first, second]) {
    assert.ok(response.answer.includes(row.id));
    assert.ok(response.answer.includes(row.title));
    assert.ok(response.answer.includes(row.severity));
  }
  assert.match(response.answer, /\*\*Serviço:\*\* checkout/);
  assert.match(response.answer, /\*\*Status:\*\* aberto/);
  assert.match(response.answer, /Todos os incidentes listados estão relacionados ao serviço \*\*checkout\*\*/);
  assert.match(response.answer, /consulte o runbook do checkout/);
  assert.equal(app.store.listIncidents().length, 2); // Formatação não altera o banco.
  assert.deepEqual(response.data, app.store.listIncidents());
});

test("listas tratam vazio, singular, serviços distintos e resolução sem inventar causa", t => {
  const app = createOpsApplication({ path: ":memory:" });
  t.after(() => app.close());
  const chat = new OpsChat(app.tools);
  const send = (message: string) => chat.respond({ message });
  assert.match(send("liste incidentes").answer, /Não há incidentes abertos/);
  const first = app.store.openIncident({ title: "Falha sem causa definida", service_id: "checkout", severity: "medium" });
  assert.match(send("liste incidentes").answer, /Existe \*\*1 incidente aberto\*\*/);
  app.store.openIncident({ title: "Falha em pagamentos", service_id: "payments", severity: "low" });
  const multiple = send("liste todos os incidentes");
  assert.match(multiple.answer, /Distribuição por serviço:/);
  assert.ok(multiple.answer.includes("**checkout** (1)"));
  assert.ok(multiple.answer.includes("**payments** (1)"));
  assert.doesNotMatch(multiple.answer, /latência|limite de 2|causa raiz/);
  app.store.resolveIncident(first.id, "Rollback aplicado");
  const resolved = send("liste incidentes resolvidos");
  assert.match(resolved.answer, /1 incidente resolvido/);
  assert.match(resolved.answer, /\*\*Resumo:\*\* Rollback aplicado/);
  assert.match(resolved.answer, /\*\*Resolvido em:\*\*/);
});

test("alertas, serviços, runbooks, abertura e resolução mostram detalhes úteis", t => {
  const app = createOpsApplication({ path: ":memory:" });
  t.after(() => app.close());
  const chat = new OpsChat(app.tools);
  const send = (message: string) => chat.respond({ message });
  const alerts = send("liste alertas");
  assert.match(alerts.answer, /3 alertas ativos/);
  assert.match(alerts.answer, /checkout-errors/);
  assert.match(alerts.answer, /Severidade/);
  assert.match(alerts.answer, /não consultei métricas em tempo real/);
  assert.match(send("liste alertas resolvidos").answer, /3 alertas resolvidos/);
  const services = send("liste serviços");
  assert.match(services.answer, /5 serviços cadastrados/);
  assert.match(services.answer, /Tier/);
  assert.match(services.answer, /indisponível/);
  const runbook = send("consulte o runbook do checkout");
  assert.match(runbook.answer, /\*\*Diagnóstico de checkout\*\*/);
  assert.match(runbook.answer, /1\. Verificar erros e deploys recentes/);
  assert.match(runbook.answer, /Nenhum comando de remediação foi executado/);
  assert.match(send("consulte o runbook do catalog").answer, /\*\*catalog\*\* não possui runbook/);
  const opened = send("abra um incidente medium do checkout");
  assert.match(opened.answer, /\*\*ID:\*\*/);
  assert.match(opened.answer, /\*\*Status:\*\* aberto/);
  const id = app.store.listIncidents()[0]!.id;
  const resolved = send(`resolva o incidente ${id} resumo: Recuperado`);
  assert.match(resolved.answer, /\*\*Resumo:\*\* Recuperado/);
  assert.match(resolved.answer, /\*\*Status:\*\* resolvido/);
});

test("texto persistido não injeta marcação nas respostas e permanece intacto em data", t => {
  const app = createOpsApplication({ path: ":memory:" });
  t.after(() => app.close());
  const chat = new OpsChat(app.tools);
  const title = "**Título**\n\n# Aviso";
  app.store.openIncident({ title, service_id: "checkout", severity: "high" });
  const response = chat.respond({ message: "liste incidentes" });
  assert.ok(response.answer.includes("\\*\\*Título\\*\\* \\# Aviso"));
  assert.doesNotMatch(response.answer, /\n# Aviso/);
  assert.equal(app.store.listIncidents()[0]?.title, title);
});
