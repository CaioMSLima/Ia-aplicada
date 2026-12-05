# Evidências — ContextBuilder com orçamento por seção

Data: 2026-10-31. Runtime: **Node.js 22.20.0**, TypeScript ESM strict.
Referências: [spec](./spec.md), [plano](./plan.md), [tarefas](./tasks.md), [checklist](./checklists/requirements.md), [guia](./quickstart.md).

## Execuções concluídas

| Verificação | Resultado |
| --- | --- |
| Typecheck, executando o compilador do projeto com Node 22 e --noEmit | Passou |
| node --import tsx --test "src/**/*.test.ts" | **258 testes passaram; 0 falhas, cancelados ou ignorados** |
| [Exemplo 008 migrado](../008-agente-llm-com-ferramentas/example.ts) | Passou; sete ferramentas, sistema e atual únicos |
| [Exemplo 013](./example.ts) | Passou; custos finais respeitam 28/25/45; cortes 1 linha / 2 mensagens / 1 memória |

Foram acrescentados 23 testes (suíte anterior: 235): cinco de configuração, dez do builder, sete de integração e um de exibição de métricas. Regressões existentes foram migradas para o contrato interno obrigatório e a métrica adicional.

## Cobertura dos critérios

| Critérios | Evidência |
| --- | --- |
| CA-1 | [Configuração](../../src/context/context-budget.test.ts): defaults, zero, override, inteiros seguros e inválidos; [startup](../../src/service/context-builder-chat.test.ts) antes de Store/cliente/chave/porta |
| CA-2/3 | [Builder](../../src/context/context-builder.test.ts): wrappers e JSON, igualdade, saldo independente, sistema/atual exatos e sufixo sem backfill |
| CA-4/5 | Builder: scores embaralhados/empatados, fato grande relevante, linhas finais LF/CRLF/CR e Unicode, sem corte parcial |
| CA-6 | Builder com entradas congeladas, resultado imutável/determinístico; integração compara mensagens e resumo/cursor antes/depois |
| CA-7/8 | [Integração](../../src/service/context-builder-chat.test.ts): fake/local/LLM, duas rodadas, IDs/resultados completos, mutação não autorizada, lote integral do sumarizador e atual original no refletor |
| CA-9 | Integração compara o JSON capturado ao acumulador; cortes contados uma vez; local sem consumo; [formatador](../../src/chat-metrics.test.ts) não imprime dados privados |
| CA-10 | Suíte completa em Node 22; HTTP e formatação CLI, documentação e exemplos offline |

Testes usam SQLite :memory:, modelo/embedder fake e HTTP local. Não houve chamada a provedor LLM, download de embedding ou uso de credenciais reais para validar esta feature. Não foi feita sessão manual interativa com modelo real.

O primeiro exemplo 013 usava orçamento 60 para memórias, que comportava ambas as candidatas. A validação detectou que essa fixture não demonstrava descarte; orçamento ajustado para 45 e exemplo reexecutado com sucesso. A política do builder permaneceu igual.

## Limites e revisão

chars/4 é estimativa; nenhum teste fake comprova qualidade semântica, custo faturado ou que o total cabe na janela de um provedor. Sistema/atual e ferramentas não têm corte global. A janela candidata mantém oito mensagens; resumo corta linhas finais conforme RF-15. Dados persistidos não são apagados pela poda.

Revisões humanas de spec/plano/tarefas/final continuam pendentes. Nenhum commit foi criado; sem novos pacotes ou migração.
