import { canonicalSeverity } from "../domain/severity-alias.js";
import { z } from "zod";
import { validate } from "../domain/validate.js";
import type { createOpsTools } from "../agents/tools.js";
import { formatAlerts, formatIncidentChange, formatIncidents, formatRunbook, formatServices } from "./ops-chat-format.js";

export const chatInputSchema = z.strictObject({
  message: z.string().trim().min(1).max(2000).describe("Um comando operacional em português, com serviço e severidade quando necessários."),
});
export interface ChatAnswer {
  answer: string;
  action: string | null;
  data: unknown;
  mode: "local";
}

/** Interpretador limitado e determinístico. Não é uma integração com LLM. */
export class OpsChat {
  constructor(private readonly tools: ReturnType<typeof createOpsTools>) {}

  respond(input: unknown): ChatAnswer {
    const { message } = validate(chatInputSchema, input);
    const text = message.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
    const reply = (answer: string, action: string | null = null, data: unknown = null): ChatAnswer => ({ answer, action, data, mode: "local" });
    const opening = /\b(?:abra|abrir|crie|criar)\s+(?:um\s+)?incidente\b/.test(text);
    const resolving = /\b(?:resolva|resolver|resolva-se)\s+(?:(?:o|um)\s+)?incidente\b/.test(text);
    const reading = /\b(?:liste|listar|mostre|mostrar|consulte|consultar|quais)\b/.test(text);
    if ((opening || resolving) && /\b(?:nao|nunca|sem|evite|talvez|se|caso)\b|\?/.test(text)) {
      return reply("Nenhuma alteração realizada. Envie uma ordem direta, sem negação ou condição, para abrir ou resolver um incidente.");
    }
    if (Number(opening) + Number(resolving) + Number(reading) > 1) {
      return reply("Envie uma operação por mensagem. Nenhuma alteração foi realizada.");
    }
    if (opening) {
      const words = new Set(text.split(/[^a-z0-9_-]+/));
      const services = this.tools.list_services.execute().filter(row => words.has(row.id));
      const severities = [...new Set((text.match(/\b(?:sev\d+|low|medium|mediu|medio|media|high|baixo|baixa|alto|alta|critical)\b/g) ?? []).map(canonicalSeverity))];
      if (services.length !== 1 || severities.length !== 1 || !["low", "medium", "high"].includes(severities[0]!)) {
        return reply('Não abri nenhum incidente: preciso de **um único serviço cadastrado** e **uma severidade**.\n\n- **Serviço:** use um ID retornado por "liste serviços".\n- **Severidade:** low (baixa), medium (média) ou high (alta).\n\nExemplo: "abra um incidente medium do checkout".');
      }
      const incident = this.tools.open_incident.execute({ title: message, service_id: services[0]!.id, severity: severities[0] });
      return reply(formatIncidentChange(incident, "open"), "open_incident", incident);
    }
    if (resolving) {
      const id = text.match(/\bincidente\s+([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\b/)?.[1];
      if (!id) return reply('Não resolvi nenhum incidente: informe o **ID completo**.\n\nUse "liste incidentes abertos" para encontrar o ID e depois envie:\n"resolva o incidente <UUID> resumo: <texto>".');
      const summary = message.match(/resumo\s*:\s*(.+)$/i)?.[1] ?? null;
      const incident = this.tools.resolve_incident.execute({ id, summary });
      return reply(formatIncidentChange(incident, "resolve"), "resolve_incident", incident);
    }
    if (reading && /\brunbook\b/.test(text)) {
      const words = new Set(text.split(/[^a-z0-9_-]+/));
      const services = this.tools.list_services.execute().filter(row => words.has(row.id));
      if (services.length !== 1) return reply('Qual serviço você deseja consultar?\n\nUse "liste serviços" para ver os IDs disponíveis. Exemplo: "consulte o runbook do checkout".');
      const runbook = this.tools.consultar_runbook.execute({ service: services[0]!.id });
      return reply(formatRunbook(runbook, services[0]!.id), "consultar_runbook", runbook);
    }
    if (reading && /\bincidentes\b/.test(text)) {
      const status = /\b(?:todos|all)\b/.test(text) ? "all" : /\b(?:resolvidos|resolved)\b/.test(text) ? "resolved" : "open";
      const incidents = this.tools.list_incidents.execute({ status });
      return reply(formatIncidents(incidents, status), "list_incidents", incidents);
    }
    if (reading && /\balertas\b/.test(text)) {
      const status = /\b(?:todos|all)\b/.test(text) ? "all" : /\b(?:resolvidos|resolved)\b/.test(text) ? "resolved" : "firing";
      const alerts = this.tools.list_alerts.execute({ status });
      return reply(formatAlerts(alerts, status), "list_alerts", alerts);
    }
    if (reading && /\bservicos\b/.test(text)) {
      const services = this.tools.list_services.execute();
      return reply(formatServices(services), "list_services", services);
    }
    return reply('Posso ajudar com estas operações:\n\n- **Serviços:** "liste serviços".\n- **Alertas:** "liste alertas" ou "liste alertas resolvidos".\n- **Incidentes:** "quais incidentes estão abertos?" ou "liste todos os incidentes".\n- **Runbooks:** "consulte o runbook do checkout".\n- **Abrir incidente:** "abra um incidente medium do checkout".\n- **Resolver incidente:** "resolva o incidente <UUID> resumo: <texto>".\n\nEnvie uma operação por mensagem. Este é o modo local: não consulto métricas em tempo real. No HTTP, o histórico é persistido por conversa; operações exigem comandos explícitos na mensagem atual.');
  }
}
