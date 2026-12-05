# Dados e invariantes — ContextBuilder

Status: contratos implementados; nenhuma tabela, migração ou persistência nova. Ver [evidências](./validation.md).
Referências: [plano](./plan.md), [spec](./spec.md), [contratos](./contracts/README.md), [sumarização existente](../012-sumarizacao-historico/data-model.md).

## ContextBudgets

Objeto readonly com summary, history e memories. Valores numéricos inteiros seguros >= 0; defaults 200, 1200, 300. Não há campo system/currentMessage/total que permita corte.

Overrides são parciais por campo na composição. Resultado da resolução é completo e imutável. Ambiente usa strings de dígitos ASCII, sem trim implícito, coerção ampla ou fallback de inválidos.

## ContextInput

| Campo | Contrato |
| --- | --- |
| system | Texto de sistema original; papel system fixo |
| message | Texto atual já validado na fronteira; papel user fixo |
| conversationSummary | string ou null; ausência equivale a null |
| history | Lista cronológica de até 8 objetos role user/assistant e content string |
| recalledMemories | Até 3 objetos id/fact/score; score numérico finito |

Builder não recebe userId, conversationId, embedding ou objetos de Store. Não refaz trim/normalização dos textos. Aplicar validação interna sem transforms; tipos/papéis inválidos e scores não finitos geram erro de contexto. Limites de entrada de domínio existentes permanecem nas suas fronteiras.

## BuiltContext

| Campo | Conteúdo |
| --- | --- |
| messages | Sequência readonly de mensagens simples role/content com source separado |
| selected.conversationSummary | Prefixo integral de linhas, ou null |
| selected.history | Sufixo da sequência candidata, sem truncar conteúdo |
| selected.recalledMemories | Fatos completos em ordem decrescente de score; empate pelo índice de entrada |
| estimatedCosts | estimated true, method chars/4, scope single-call; system/summary/history/memories/currentMessage/total |
| pruning | summaryLinesDropped, historyMessagesDropped, memoriesDropped |

Fontes de messages limitam-se às cinco seções da base. toolMessages/toolDefinitions pertencem à execução e ao ContextMeter. Total preparado soma apenas a base e não representa consumo real.

Saída tem cópias profundamente imutáveis. Não retornar referência mutável de array/objeto de entrada. Igualdade estrutural, seleção e custos são determinísticos para a mesma entrada e limites.

## Contagens

- historyMessagesDropped = quantidade candidata menos selecionada; máximo 8.
- memoriesDropped = quantidade candidata menos selecionada; máximo 3.
- summaryLinesDropped = linhas físicas candidatas menos linhas retidas; ausência/sem conteúdo gera zero.
- LF, CRLF ou CR delimitam linhas; quebra final não cria item extra. Linhas vazias internas são unidades contadas.
- Resumo de uma linha que não cabe tem uma linha removida, mesmo com vários tópicos na mesma linha.
- Omitir por teto zero também conta os candidatos removidos.
- Todos os contadores são inteiros seguros não negativos; não contêm texto nem identificadores.

## Mensagens e estimativa

Cada mensagem final tem propriedades role e content; custo individual = ceil(JSON.stringify(message).length / 4), com length em unidades UTF-16. Somar custos individuais por source. Rótulos, aspas, escapes, quebras serializadas e JSON de memórias participam.

Invariantes:
1. summary <= budgets.summary, history <= budgets.history, memories <= budgets.memories.
2. Sistema e atual mantêm conteúdo/papéis; atual aparece uma vez.
3. Ordem: system, summary opcional, history, memories opcionais, currentMessage.
4. Seção omitida não deixa wrapper vazio; saldo de outra seção não interfere.
5. Histórico selecionado é sufixo exato; resumo selecionado é prefixo em limites de linhas; fatos não são truncados.
6. Dados persistidos e lote/cursor de sumarização são iguais antes e depois da poda.

## StrategyInput e execução

Contrato interno passa a exigir preparedContext: BuiltContext. Campos message/history/recalledMemories/conversationSummary são preenchidos pelo serviço a partir da atual original e da seleção. Não aceitar preparedContext vindo de HTTP/CLI.

Trilha de execução mutável é uma cópia da base seguida de mensagens assistant/tool. Não modificar BuiltContext. Autorizações/reflexão usam message original; sumarização usa seu snapshot próprio.

## Resposta pública

Métricas existentes de histórico/memória passam a contar seleção disponível. Adicionar contextPruning com os três contadores. ContextMeter mantém scope turn e conta cada envio; promptTokens continua usage, podendo ser null. Local permanece com consumo zero.

Nenhuma alteração em messages, memories ou conversation_summaries; nenhuma migração. Reduzir tetos não modifica resumo/revision/through_seq nem recalcula embeddings.
