import type { Incident, IncidentFilter } from "../domain/incident.js";
import type { Alert, AlertFilter, Runbook, Service } from "../domain/ops.js";

// Conteúdo do banco não deve criar novos cabeçalhos ou itens Markdown por acidente.
function text(value: string): string {
  return value.replace(/\s+/g, " ").trim().replace(/([\\`*_{}\[\]<>#|])/g, "\\$1");
}

const incidentStates = { open: "aberto", mitigated: "mitigado", resolved: "resolvido" } as const;
const serviceStates = { healthy: "saudável", degraded: "degradado", down: "indisponível" } as const;

function date(value: string): string {
  const parsed = new Date(value);
  return Number.isNaN(parsed.valueOf()) ? text(value) : `${new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short", timeStyle: "medium", timeZone: "UTC",
  }).format(parsed)} UTC`;
}

function incidentDetails(row: Incident): string {
  const lines = [
    `   - **Serviço:** ${text(row.service_id)}`,
    `   - **Severidade:** ${row.severity}`,
    `   - **Status:** ${incidentStates[row.status]}`,
    `   - **Aberto em:** ${date(row.created_at)}`,
  ];
  if (row.resolved_at) lines.push(`   - **Resolvido em:** ${date(row.resolved_at)}`);
  if (row.status === "resolved") lines.push(`   - **Resumo:** ${row.summary ? text(row.summary) : "não informado"}`);
  return lines.join("\n");
}

function serviceSummary(rows: { service_id: string }[]): string {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(row.service_id, (counts.get(row.service_id) ?? 0) + 1);
  return [...counts].map(([id, count]) => `**${text(id)}** (${count})`).join(", ");
}

export function formatIncidents(rows: Incident[], filter: IncidentFilter): string {
  const adjective = filter === "open" ? ["aberto", "abertos"] : filter === "resolved" ? ["resolvido", "resolvidos"] : ["registrado", "registrados"];
  if (!rows.length) return `Não há incidentes ${adjective[1]} no momento.\n\nVocê pode consultar os alertas com: "liste alertas".`;
  const singular = rows.length === 1;
  const header = `${singular ? "Existe" : "Existem"} **${rows.length} ${singular ? "incidente" : "incidentes"} ${adjective[singular ? 0 : 1]}** no momento:`;
  const items = rows.map((row, index) => `${index + 1}. **[${text(row.id)}]** — ${text(row.title)}\n${incidentDetails(row)}`);
  const services = new Set(rows.map(row => row.service_id));
  const summary = services.size === 1
    ? `${singular ? "O incidente listado está relacionado" : "Todos os incidentes listados estão relacionados"} ao serviço **${text(rows[0]!.service_id)}**.`
    : `Distribuição por serviço: ${serviceSummary(rows)}.`;
  const next = filter === "resolved"
    ? 'Para acompanhar pendências, use "liste incidentes abertos".'
    : `Você pode consultar um runbook com "consulte o runbook do ${text(rows[0]!.service_id)}" ou resolver um incidente com "resolva o incidente <ID> resumo: <texto>".`;
  return [header, ...items, summary, next].join("\n\n");
}

export function formatIncidentChange(row: Incident, operation: "open" | "resolve"): string {
  const heading = operation === "open" ? "Incidente aberto com sucesso." : "Incidente resolvido. Se já estava resolvido, os dados anteriores foram preservados.";
  return `${heading}\n\n**ID:** ${text(row.id)}\n**Título:** ${text(row.title)}\n${incidentDetails(row).replace(/^   /gm, "")}\n\n${operation === "open"
    ? 'Para consultar os registros, use "liste incidentes abertos".'
    : 'Para consultar o histórico, use "liste incidentes resolvidos".'}`;
}

export function formatAlerts(rows: Alert[], filter: AlertFilter): string {
  const adjective = filter === "firing" ? ["ativo", "ativos"] : filter === "resolved" ? ["resolvido", "resolvidos"] : ["registrado", "registrados"];
  if (!rows.length) return `Não há alertas ${adjective[1]} no momento.`;
  const header = `${rows.length === 1 ? "Existe" : "Existem"} **${rows.length} ${rows.length === 1 ? "alerta" : "alertas"} ${adjective[rows.length === 1 ? 0 : 1]}**:`;
  const items = rows.map((row, index) => `${index + 1}. **[${text(row.id)}]** — ${text(row.title)}\n   - **Serviço:** ${text(row.service_id)}\n   - **Severidade:** ${row.severity}\n   - **Status:** ${row.status === "firing" ? "ativo" : "resolvido"}\n   - **Registrado em:** ${date(row.created_at)}`);
  return [header, ...items, `Distribuição por serviço: ${serviceSummary(rows)}.`,
    `Você pode consultar as orientações com "consulte o runbook do ${text(rows[0]!.service_id)}". Estes são os alertas cadastrados; não consultei métricas em tempo real.`].join("\n\n");
}

export function formatServices(rows: Service[]): string {
  if (!rows.length) return "Nenhum serviço cadastrado.";
  const items = rows.map((row, index) => `${index + 1}. **${text(row.id)}** — ${text(row.name)}\n   - **Tier:** ${row.tier}\n   - **Status cadastrado:** ${serviceStates[row.status]}`);
  return [`${rows.length === 1 ? "Existe" : "Existem"} **${rows.length} ${rows.length === 1 ? "serviço cadastrado" : "serviços cadastrados"}**:`, ...items,
    'Os estados são os valores salvos no banco, não uma sondagem em tempo real. Para investigar, use "liste alertas" ou consulte o runbook do serviço.'].join("\n\n");
}

export function formatRunbook(row: Runbook | null, service: string): string {
  if (!row) return `O serviço **${text(service)}** não possui runbook cadastrado.\n\nVocê pode consultar os alertas com "liste alertas".`;
  const steps = row.content.split(/\r?\n+|(?<=[.!?])\s+/u).map(part => part.trim()).filter(Boolean);
  return [`**${text(row.title)}**`, `**Serviço:** ${text(row.service_id)}`,
    ...steps.map((step, index) => `${index + 1}. ${text(step)}`),
    "Estas são orientações cadastradas. Nenhum comando de remediação foi executado."].join("\n\n");
}
