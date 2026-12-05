# Contratos — 001-gerenciamento-de-tarefas

Referências: [spec](../spec.md), [plano](../plan.md), [modelo](../data-model.md).

## HTTP

| Operação | Rota | Entrada |
| --- | --- | --- |
| Criar | POST /tasks | Objeto com title. |
| Listar | GET /tasks | filter opcional: all/open/done. |
| Concluir | PATCH /tasks/:id/complete | ID UUID na rota. |
| Remover | DELETE /tasks/:id | ID UUID na rota. |

Criação e consultas expõem id/title/status. Erros previsíveis são traduzidos na borda sem alterar a coleção. Status HTTP, envelopes e demais detalhes seguem o [plano](../plan.md) e as [rotas](../../../src/http/task-routes.ts).

A CLI HTTP prevista originalmente é histórica. Para o contrato vigente da CLI, consultar a [feature 002](../../002-persistencia-json-cli/contracts/README.md).
