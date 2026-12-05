# Pesquisa e decisões — 002-persistencia-json-cli

Fontes locais: [especificação](./spec.md), [plano](./plan.md) e [constituição](../constitution.md).

Documento complementar extraído dos artefatos existentes; não representa uma nova pesquisa externa nem aprovação humana.

| Decisão | Motivo e consequência |
| --- | --- |
| CLI independente com JSON | Decisão confirmada na spec; funcionamento sem servidor. |
| Exclusividade por lock e escrita em temporário | Reduzir perda de alterações e preservar arquivo válido em falhas. |
| Validação estrita do documento | Não substituir conteúdo inválido por coleção vazia. |
| API em memória separada | Preservar comportamento HTTP existente; sem sincronização com a CLI. |

## Alternativas e limites

A CLI cliente HTTP da feature 001 foi substituída nesta feature. JSON regrava a coleção e exige coordenação de escritores cooperantes; o plano detalha limites no Windows e em diretórios sincronizados.
