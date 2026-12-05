# Modelo de dados — 002-persistencia-json-cli

Referências: [spec](./spec.md), [plano](./plan.md), [contratos](./contracts/README.md).

## Tarefa

Fonte: [domínio atual](../../src/domain/task.ts).

| Campo | Tipo/regra |
| --- | --- |
| id | String UUID; identidade preservada nas alterações. |
| title | String com trim nas extremidades; tamanho de 1 a 120 unidades UTF-16; repetição permitida. |
| status | open ou done; criação inicia em open. |

Filtro: all/open/done, default all. Concluir transforma open em done; repetição mantém done. Remover exclui a tarefa. Operações sobre ID ausente falham sem alterar as demais.

## Documento JSON

Objeto estrito com version igual a 1 e tasks contendo tarefas com IDs únicos. Títulos armazenados devem estar normalizados; a leitura não deve reparar silenciosamente conteúdo inválido. Arquivo inexistente permite coleção vazia; arquivo vazio, JSON inválido ou versão desconhecida geram erro.

Fonte: [schema de persistência](../../src/store/task-file-schema.ts). A API mantém coleção em memória independente.
