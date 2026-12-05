# Referencia historica enviada

Este trecho contem erros corrigidos na implementacao real; nao e executavel.

```typescript
// SQLite reference: implementation lives in src/store.
export { SqliteOpsStore } from "../../src/store/sqlite-ops-stores.js";
export type { OpsStore, incident, incidentFilter } from "../../src/store/ops-store.js";

export class SqliteOpsStore implements OpsStore {
  _db: DatabaseSync;

  constructor(path = process.env.OPSPILOT_DB ?? "./data/opspilot.db") {
    this._db = new DatabaseSync(path);
    this._db.exec(`
      CREATE TABLE IF NOT EXISTS incidents(
        id TEXT PRIMARY KEY,
        tile TEXT NOT NULL,
        service_id TEXT NOT NULL,
        severity TEXT NOT NULL CHECK (severity IN ('sev1', 'sev2', 'sev3)),
        status TEXT NOT NULL CHECK (status IN ('open', 'mitigated', 'resolved))
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        resolved_at DATETIME,
        summary TEXT
      )
      `// service, alerts, runbooks e o seed idempotente da Mercadinho
    )
  }

  listIncidents(filter: incidentFilter): incident[] {
    const where = filter === "all" ? "" : `WHERE status = ?`;
    const stmt = this._db.prepare(`SELECT incidents ${where} ORDER BY created_at`)
    return (filter === "all" ? stmt.all() : stmt.all(filter)) as incident[];
  }

  //listAlerts, openIncidents(), resolveIncident(), getRunbbook(): mesmo padrão preparade statements + tretorno tipado

}
```
