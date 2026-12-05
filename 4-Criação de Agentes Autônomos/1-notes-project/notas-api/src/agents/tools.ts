import { guardMutation } from "../service/mutation-gate.js";
import { openIncidentSchema } from "../domain/incident.js";
import { OpsService, listIncidentsInputSchema, listAlertsInputSchema, runbookInputSchema,
  resolveIncidentInputSchema, emptyOpsInputSchema } from "../service/ops-service.js";
import { providerStatusInputSchema } from "../domain/provider-status.js";
import { ProviderStatusService } from "../service/provider-status-service.js";

/** Registro local independente de SDK. Toda execução é validada pelo service. */
export function createOpsTools(service: OpsService, providerStatus = new ProviderStatusService()) {
  return {
    check_provider_status: {
      description: "Consulta o status público agregado de GitHub ou Cloudflare quando houver suspeita de dependência externa fora do ar ou dúvida: é nosso ou do provedor? provider aceita github (padrão) ou cloudflare. Retorna indicador e descrição em uma linha; falhas são observações textuais, sem exceção externa. Somente leitura, até três tentativas de seis segundos; não comprova causa do incidente, não remedia nem altera dados locais.",
      inputSchema: providerStatusInputSchema,
      execute: (input: unknown = {}, signal?: AbortSignal) => providerStatus.check(input, signal),
    },
    list_services: {
      description: "Lista os serviços para identificar IDs, criticidade e saúde antes do diagnóstico. Sem parâmetros; retorna id, name, tier e status. Somente leitura, sem sondagem em tempo real; IDs desconhecidos não são descobertos automaticamente.",
      inputSchema: emptyOpsInputSchema,
      execute: (input: unknown = {}) => service.listServices(input),
    },
    list_alerts: {
      description: "Consulta alertas ao investigar sintomas. Use status firing (padrão), resolved ou all; retorna alertas persistidos com serviço, severidade e data. Somente leitura; não resolve alertas e não monitora infraestrutura ao vivo. Filtro inválido é rejeitado.",
      inputSchema: listAlertsInputSchema,
      execute: (input: unknown = {}) => service.listAlerts(input),
    },
    list_incidents: {
      description: "Consulta incidentes antes de abrir outro ou acompanhar uma resolução. status aceita open (padrão), resolved ou all, que inclui mitigated; retorna incidentes e seus campos de resolução. Somente leitura; lista vazia significa ausência no filtro. Não altera o estado nem detecta duplicatas automaticamente.",
      inputSchema: listIncidentsInputSchema,
      execute: (input: unknown = {}) => service.listIncidents(input),
    },
    consultar_runbook: {
      description: "Consulta orientações de diagnóstico antes de propor ações para um serviço. Informe service com ID de list_services; retorna título e conteúdo ou null para serviço sem runbook. Somente leitura: não executa comandos. Serviço desconhecido gera SERVICE_NOT_FOUND; confirme ações com o responsável.",
      inputSchema: runbookInputSchema,
      execute: (input: unknown) => service.getRunbook(input),
    },
    open_incident: {
      description: "Abre incidente quando uma falha com impacto requer acompanhamento, após consultar alertas e incidentes existentes. Informe title, service_id conhecido e severity high/medium/low; retorna incidente open com ID e data. Grava no banco; não corrige o serviço nem evita duplicatas. Serviço desconhecido ou entrada inválida é rejeitado.",
      inputSchema: openIncidentSchema,
      execute: (input: unknown) => { guardMutation("open_incident", input); return service.openIncident(input); },
    },
    resolve_incident: {
      description: "Resolve incidente após confirmação da recuperação. Informe id e summary opcional; retorna estado resolved, data e resumo. Grava no banco, sem executar remediação; repetir preserva a primeira resolução. ID inexistente gera INCIDENT_NOT_FOUND; omitir resumo grava null.",
      inputSchema: resolveIncidentInputSchema,
      execute: (input: unknown) => { guardMutation("resolve_incident", input); return service.resolveIncident(input); },
    },
  };
}
