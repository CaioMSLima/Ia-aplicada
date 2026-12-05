import { z } from "zod";
import { incidentSeveritySchema } from "./incident.js";

export const serviceIdSchema = z.string().trim().min(1).describe("Identificador do serviço, por exemplo checkout.");
export const serviceSchema = z.strictObject({
  id: serviceIdSchema,
  name: z.string().min(1),
  tier: z.enum(["tier1", "tier2", "tier3"]),
  status: z.enum(["healthy", "degraded", "down"]),
});
export const alertSchema = z.strictObject({
  id: z.string().min(1),
  service_id: serviceIdSchema,
  title: z.string().min(1),
  severity: incidentSeveritySchema,
  status: z.enum(["firing", "resolved"]),
  created_at: z.string().min(1),
});
export const alertFilterSchema = z.enum(["firing", "resolved", "all"]);
export const runbookSchema = z.strictObject({
  service_id: serviceIdSchema,
  title: z.string().min(1),
  content: z.string().min(1),
});
export const opsSeedSchema = z.strictObject({
  services: z.array(serviceSchema),
  alerts: z.array(alertSchema),
  runbooks: z.array(runbookSchema),
});
export type Service = z.infer<typeof serviceSchema>;
export type Alert = z.infer<typeof alertSchema>;
export type AlertFilter = z.infer<typeof alertFilterSchema>;
export type Runbook = z.infer<typeof runbookSchema>;
export type OpsSeed = z.infer<typeof opsSeedSchema>;

export class ServiceNotFoundError extends Error {
  readonly code = "SERVICE_NOT_FOUND";
  constructor(readonly service: string) {
    super("Serviço não encontrado.");
    this.name = "ServiceNotFoundError";
  }
}
