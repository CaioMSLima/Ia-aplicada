import { createOpsTools } from "./agents/tools.js";
import { OpsService } from "./service/ops-service.js";
import { SqliteOpsStore } from "./store/sqlite-ops-stores.js";
import type { OpsStore } from "./store/ops-store.js";
import { ProviderStatusService, type ProviderFetch } from "./service/provider-status-service.js";

export interface OpsApplicationOptions { path?: string; approvals?: boolean; store?: OpsStore; fetch?: ProviderFetch }

export function createOpsApplication(options: OpsApplicationOptions = {}) {
  const store = options.store ?? new SqliteOpsStore(options.path, options.approvals);
  const service = new OpsService(store);
  const providerStatus = new ProviderStatusService(options.fetch);
  return { store, service, tools: createOpsTools(service, providerStatus), close: () => store.close() };
}
