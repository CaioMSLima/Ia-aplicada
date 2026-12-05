# Modelo de dados operacional

Estado atual após autorização para completar o domínio em 2026-10-23. Referências: [spec](./spec.md), [plano](./plan.md), [contratos](./contracts/README.md).

Os modelos foram definidos localmente, pois o checkout não continha tipos OpsPilot de referência. SQLite e mock compartilham os mesmos schemas.

| Tabela | Campos | Domínios fechados |
| --- | --- | --- |
| service | id (PK), name, tier, status | tier1/tier2/tier3; healthy/degraded/down |
| alerts | id (PK), service_id (FK), title, severity, status, created_at | sev1/sev2/sev3; firing/resolved |
| incidents | id (PK), title, service_id, severity, status, created_at, resolved_at, summary | sev1/sev2/sev3; open/mitigated/resolved |
| runbook | service_id (PK e FK), title, content | Nenhum |

Todos os campos são obrigatórios, exceto resolved_at e summary (SQL NULL). O seed usa datas ISO fixas; novas operações usam UTC ISO 8601. IDs novos são UUIDs. A ordenação de incidentes/alertas é created_at, id; serviços são ordenados por id.

CHECK protege cada campo fechado. alerts e runbook referenciam service; para compatibilidade com o banco de incidentes já entregue, não se reescreve sua tabela para adicionar FK. Novos incidentes validam existência do serviço na store. Não há remoção de serviços na interface.

A resolução grava estado, data e resumo num único UPDATE; repetição preserva a primeira resolução. Status mitigated pode existir no banco e é incluído em all; não há comando de mitigação nesta feature.

## Cenário Mercadinho

Cinco serviços: checkout, payments, auth, catalog e inventory. Seis alertas, três firing e três resolved. Runbooks de checkout/payments/auth. O catálogo e os textos foram definidos nesta feature; não representam cópia de um mock externo. O [seed compartilhado](../../src/domain/mercadinho.ts) é a fonte canônica.

Carga em transação com conflito por chave e DO NOTHING: registros existentes nunca são sobrescritos. Falhas de referência causam rollback, sem carga parcial.
