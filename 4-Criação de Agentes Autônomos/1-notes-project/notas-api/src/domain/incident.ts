import { z } from "zod";

export const incidentStatusSchema = z.enum(["open", "mitigated", "resolved"]);
export const incidentFilterSchema = z.enum(["open", "resolved", "all"]);
export const incidentSeveritySchema = z.enum(["high", "medium", "low"]);
export const openIncidentSchema = z.strictObject({
  title: z.string().trim().min(1).describe("Título do incidente."),
  service_id: z.string().trim().min(1).describe("Identificador do serviço afetado."),
  severity: incidentSeveritySchema.describe("Severidade: high, medium ou low."),
});
export const incidentSchema = z.strictObject({
  id: z.string().min(1),
  title: z.string().min(1),
  service_id: z.string().min(1),
  severity: incidentSeveritySchema,
  status: incidentStatusSchema,
  created_at: z.string().min(1),
  resolved_at: z.string().nullable(),
  summary: z.string().nullable(),
});
export type Incident = z.infer<typeof incidentSchema>;
export type IncidentFilter = z.infer<typeof incidentFilterSchema>;
export type OpenIncidentInput = z.infer<typeof openIncidentSchema>;

export class IncidentNotFoundError extends Error {
  readonly code = "INCIDENT_NOT_FOUND";
  constructor(readonly id: string) {
    super("Incidente não encontrado.");
    this.name = "IncidentNotFoundError";
  }
}

export class OpsStorageError extends Error {
  readonly code = "OPS_STORAGE_ERROR";
  constructor(cause: unknown) {
    super("Não foi possível acessar o armazenamento de operações.", { cause });
    this.name = "OpsStorageError";
  }
}
