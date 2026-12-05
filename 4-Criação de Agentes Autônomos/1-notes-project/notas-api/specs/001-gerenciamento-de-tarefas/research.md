# Pesquisa e decisões — 001-gerenciamento-de-tarefas

Fontes locais: [especificação](./spec.md), [plano](./plan.md) e [constituição](../constitution.md).

Documento complementar extraído dos artefatos existentes; não representa uma nova pesquisa externa nem aprovação humana.

| Decisão | Motivo e consequência |
| --- | --- |
| HTTP nativo e camadas explícitas | Stack definida pelo projeto; domínio sem I/O. |
| Store atrás de interface | Permitir testes isolados e implementação alternativa de persistência. |
| Título normalizado e tamanho UTF-16 | Regra explicitada no domínio e no plano. |
| Conclusão idempotente | Repetir conclusão de tarefa concluída retorna sucesso. |

## Alternativas e limites

A CLI HTTP compartilhada descrita originalmente foi substituída pela feature 002. Este documento preserva o contexto histórico; o uso atual da CLI está no guia da feature 002.
