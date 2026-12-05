# Modelo de dados — MCP OpsPilot

Referências: [spec](./spec.md), [plano](./plan.md), [contratos](./contracts/README.md).

Não há entidade ou tabela nova. O adaptador usa dados de OpsStore existentes e somente envelopes de transporte MCP.

| Entrada | Fonte única | Regras preservadas |
| --- | --- | --- |
| list_alerts | listAlertsInputSchema, via registro de tools | status opcional firing/resolved/all; default firing; campo descrito. |
| open_incident | openIncidentSchema, via registro de tools | title/service_id não vazios; trim; severity sev1/sev2/sev3; campos obrigatórios. |
| resolve_incident | resolveIncidentInputSchema, via registro de tools | id não vazio; summary opcional, string ou null. |

Os três objetos de entrada são estritos. Passar a referência do schema completo ao SDK; a descoberta deriva JSON Schema dessa fonte, sem segunda definição de enum/default/campo.

## Saídas e erros

list_alerts retorna array de Alert. As mutações retornam Incident com id, title, service_id, severity, status, created_at, resolved_at e summary. Campos de resolução podem ser null. A resolução repetida preserva dados já confirmados.

O envelope de sucesso MCP contém content com item text e JSON do resultado. Erro do handler usa isError true e texto JSON com error.code/message e details quando aplicável. Erro de protocolo/validação do SDK segue o contrato do próprio SDK. Não alterar o modelo operacional nem converter severity/estado para valores diferentes no JSON.

## Configuração e lifecycle

Identidade confirmada no exemplo do usuário: name opspilot, version 1.0.0. Runtime recebe OPSPILOT_DB antes de criar a store; default ./data/opspilot.db. :memory: existe apenas dentro de cada processo/instância.

Estado de fechamento da composição é transitório e idempotente, sem persistência de sessões MCP. Não criar histórico, autenticação, memória de conversa ou dados de cliente no banco.
