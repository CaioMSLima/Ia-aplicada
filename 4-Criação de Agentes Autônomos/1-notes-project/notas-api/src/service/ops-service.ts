import { z } from "zod";
import { incidentFilterSchema, openIncidentSchema } from "../domain/incident.js";
import { alertFilterSchema, serviceIdSchema } from "../domain/ops.js";
import { validate } from "../domain/validate.js";
import type { OpsStore } from "../store/ops-store.js";

export const listIncidentsInputSchema = z.strictObject({
  status: incidentFilterSchema.default("open").describe("open: abertos; resolved: resolvidos; all: inclui também mitigados. Padrão open."),
});
export const listAlertsInputSchema = z.strictObject({
  status: alertFilterSchema.default("firing").describe("Estado dos alertas: firing, resolved ou all. Padrão firing."),
});
export const runbookInputSchema = z.strictObject({ service: serviceIdSchema });
export const resolveIncidentInputSchema = z.strictObject({
  id: z.string().min(1).describe("Identificador retornado ao abrir ou listar um incidente."),
  summary: z.string().nullable().optional().describe("Resumo da resolução; omitido ou null registra ausência de resumo."),
});
export const emptyOpsInputSchema = z.strictObject({});

export class OpsService {
  constructor(private readonly store: OpsStore) {}
  listServices(input: unknown = {}) { validate(emptyOpsInputSchema, input); return this.store.listServices(); }
  listAlerts(input: unknown = {}) { return this.store.listAlerts(validate(listAlertsInputSchema, input).status); }
  listIncidents(input: unknown = {}) { return this.store.listIncidents(validate(listIncidentsInputSchema, input).status); }
  getRunbook(input: unknown) { return this.store.getRunbook(validate(runbookInputSchema, input).service); }
  openIncident(input: unknown) { return this.store.openIncident(validate(openIncidentSchema, input)); }
  resolveIncident(input: unknown) {
    const { id, summary } = validate(resolveIncidentInputSchema, input);
    return this.store.resolveIncident(id, summary);
  }
}
