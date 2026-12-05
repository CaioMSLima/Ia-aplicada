import { randomUUID } from "node:crypto";
import { z } from "zod";
import { mercadinhoSeed } from "../domain/mercadinho.js";
import { incidentFilterSchema, openIncidentSchema, IncidentNotFoundError, OpsStorageError,
  type Incident, type IncidentFilter, type OpenIncidentInput } from "../domain/incident.js";
import { alertFilterSchema, opsSeedSchema, serviceIdSchema, ServiceNotFoundError,
  type OpsSeed, type AlertFilter } from "../domain/ops.js";
import { validate } from "../domain/validate.js";
import type { OpsStore } from "./ops-store.js";

export class InMemoryOpsStore implements OpsStore {
  #data: OpsSeed = { services: [], alerts: [], runbooks: [] };
  #incidents: Incident[] = [];
  #closed = false;
  constructor(private readonly id: () => string = randomUUID, private readonly now: () => string = () => new Date().toISOString()) { this.seed(); }
  private check() { if (this.#closed) throw new OpsStorageError(new Error("Store fechada.")); }
  seed(data: OpsSeed = mercadinhoSeed()): void {
    this.check();
    const next = structuredClone(this.#data);
    const value = validate(opsSeedSchema, data);
    for (const row of value.services) if (!next.services.some(item => item.id === row.id)) next.services.push(row);
    for (const row of value.alerts) {
      if (next.alerts.some(item => item.id === row.id)) continue;
      if (!next.services.some(item => item.id === row.service_id)) throw new OpsStorageError(new Error("Serviço do alerta ausente."));
      next.alerts.push(row);
    }
    for (const row of value.runbooks) {
      if (next.runbooks.some(item => item.service_id === row.service_id)) continue;
      if (!next.services.some(item => item.id === row.service_id)) throw new OpsStorageError(new Error("Serviço do runbook ausente."));
      next.runbooks.push(row);
    }
    this.#data = structuredClone(next);
  }
  listServices() { this.check(); return structuredClone(this.#data.services).sort((a, b) => a.id.localeCompare(b.id)); }
  listAlerts(filter: AlertFilter = "firing") {
    this.check();
    const value = validate(alertFilterSchema, filter);
    return structuredClone(this.#data.alerts.filter(row => value === "all" || row.status === value))
      .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
  }
  private requireService(id: string) {
    if (!this.#data.services.some(row => row.id === id)) throw new ServiceNotFoundError(id);
  }
  getRunbook(service: string) {
    this.check();
    const id = validate(serviceIdSchema, service);
    this.requireService(id);
    return structuredClone(this.#data.runbooks.find(row => row.service_id === id) ?? null);
  }
  listIncidents(filter: IncidentFilter = "open") {
    this.check();
    const value = validate(incidentFilterSchema, filter);
    return structuredClone(this.#incidents.filter(row => value === "all" || row.status === value))
      .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
  }
  openIncident(input: OpenIncidentInput): Incident {
    this.check();
    const value = validate(openIncidentSchema, input);
    this.requireService(value.service_id);
    const id = this.id();
    if (this.#incidents.some(row => row.id === id)) throw new OpsStorageError(new Error("ID duplicado."));
    const row: Incident = { ...value, id, status: "open", created_at: this.now(), resolved_at: null, summary: null };
    this.#incidents.push(row);
    return { ...row };
  }
  resolveIncident(id: string, summary: string | null = null): Incident {
    this.check();
    validate(z.string().min(1), id);
    validate(z.string().nullable(), summary);
    const row = this.#incidents.find(item => item.id === id);
    if (!row) throw new IncidentNotFoundError(id);
    if (row.status !== "resolved") Object.assign(row, { status: "resolved", resolved_at: this.now(), summary });
    return { ...row };
  }
  protected transaction<T>(operation: () => T): T {
    const previous=structuredClone(this.#incidents);
    try { return operation(); } catch(error) { this.#incidents=previous; throw error; }
  }
  close() { this.#closed = true; }
}
