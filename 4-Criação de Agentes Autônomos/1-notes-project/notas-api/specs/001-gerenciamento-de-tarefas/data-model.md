# Modelo de dados — 001-gerenciamento-de-tarefas

Referências: [spec](./spec.md), [plano](./plan.md), [contratos](./contracts/README.md).

## Tarefa

Fonte: [domínio atual](../../src/domain/task.ts).

| Campo | Tipo/regra |
| --- | --- |
| id | String UUID; identidade preservada nas alterações. |
| title | String com trim nas extremidades; tamanho de 1 a 120 unidades UTF-16; repetição permitida. |
| status | open ou done; criação inicia em open. |

Filtro: all/open/done, default all. Concluir transforma open em done; repetição mantém done. Remover exclui a tarefa. Operações sobre ID ausente falham sem alterar as demais.

## Persistência e evolução

A API usa memória; reinício apaga sua coleção. A spec original previa CLI compartilhada via HTTP. A [feature 002](../002-persistencia-json-cli/spec.md) substitui essa parte com coleção JSON independente para a CLI.
