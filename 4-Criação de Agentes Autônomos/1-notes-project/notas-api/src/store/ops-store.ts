import type { Incident, IncidentFilter, OpenIncidentInput } from "../domain/incident.js";
import type { Service, Alert, AlertFilter, Runbook, OpsSeed } from "../domain/ops.js";

export type { Incident, IncidentFilter, OpenIncidentInput } from "../domain/incident.js";
// Compatibilidade com os nomes de tipos usados na referência enviada.
export type incident = Incident;
export type incidentFilter = IncidentFilter;

/** Contrato compartilhado entre SQLite e mock reproduzível. */
export interface OpsStore {
  listServices(): Service[];
  listAlerts(filter?: AlertFilter): Alert[];
  /** Serviço ausente gera erro; serviço sem runbook retorna null. */
  getRunbook(service: string): Runbook | null;
  seed(data?: OpsSeed): void;
  listIncidents(filter?: IncidentFilter): Incident[];
  openIncident(input: OpenIncidentInput): Incident;
  /** Resolução repetida preserva o primeiro resumo e instante confirmados. */
  resolveIncident(id: string, summary?: string | null): Incident;
  close(): void;
}
