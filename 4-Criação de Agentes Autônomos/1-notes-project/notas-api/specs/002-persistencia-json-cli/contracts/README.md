# Contratos — 002-persistencia-json-cli

Referências: [spec](../spec.md), [plano](../plan.md), [modelo](../data-model.md).

## CLI atual

| Comando | Entrada |
| --- | --- |
| create | --title <texto> |
| list | --filter all\|open\|done opcional, padrão all |
| complete | <id> |
| remove | <id> |

Todos aceitam --data-file <caminho>; padrão data/cli-tasks.json ancorado na aplicação. Caminhos personalizados são relativos ao diretório de execução. --base-url é rejeitado.

Sucesso usa stdout e saída 0; argumentos inválidos usam stderr e saída 2; falhas de armazenamento usam saída 1. Nenhuma mutação deve ser apresentada como sucesso antes de salvar. Os formatos exatos de saída são os definidos no [plano](../plan.md).

HTTP permanece independente em memória, conforme a [feature 001](../../001-gerenciamento-de-tarefas/contracts/README.md).
