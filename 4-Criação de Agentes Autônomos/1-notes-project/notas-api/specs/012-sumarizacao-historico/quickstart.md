# Guia — Sumarização incremental do histórico

Implementado em 2026-10-30; revisão humana pendente.
Referências: [spec](./spec.md), [plano](./plan.md), [contratos](./contracts/README.md), [evidências](./validation.md).

## Usar no chat

~~~powershell
npm run chat
~~~

Entre com um identificador de teste e mantenha a mesma conversa. Cada envio confirmado gera duas mensagens. Antes da nona requisição existem 16 mensagens, das quais 8 saíram da janela; esse é o primeiro momento normal de atualização. /nova cria outra conversa e zera esse histórico, preservando memórias por usuário.

No modo LLM, o modelo já configurado precisa suportar JSON Schema estrito. A configuração de chave/modelo segue o fluxo existente; esta feature não troca modelo nem lê .env. No modo local não há nova chamada ao provedor.

Para desativar gerações novas no terminal de inicialização:

~~~powershell
$env:SUMMARIZATION_ENABLED = "0"
npm run chat
~~~

Para habilitar novamente no modo LLM:

~~~powershell
$env:SUMMARIZATION_ENABLED = "1"
npm run chat
~~~

Desativar geração ainda permite ler resumo previamente persistido. Em modo local sem sumarizador injetado, a janela é oito, mas não há compreensão semântica nem geração local de resumo.

## Gatilho e dados

| Mensagens confirmadas antes da resposta | Elegíveis novas | Ação |
| --- | --- | --- |
| 8 | 0 | Sem atualização |
| 14 | 6 | Aguarda lote |
| 16 | 8 | Primeiro resumo |
| 22, após primeiro resumo | 6 | Reutiliza resumo |
| 24, após primeiro resumo | 8 | Mescla próximo lote |

Messages permanece integral no banco. conversation_summaries armazena o resumo corrente e a cobertura por seq/revisão. Sequências globais podem ter lacunas entre conversas; o gatilho usa número de linhas daquela conversa.

Até sete mensagens antigas podem ficar temporariamente fora do prompt até fechar o lote. A ordem é sistema → resumo como dados → oito mensagens recentes → memórias recuperadas → atual. O resumo não autoriza incidentes/forget nem alimenta o refletor como uma declaração nova.

## Métricas e evento

Após resposta, o CLI mostra:
- historyMessages: até 8.
- contextBreakdown.summary: estimativa da fonte resumo, incluída no total da estratégia.
- summaryCalls: chamadas desta atualização atribuídas ao proprietário.
- summaryPromptTokens: soma do usage da manutenção, null quando indisponível.
- summaryStatus: disabled, not_due, updated, shared, cooldown, failed ou conflict.

promptTokens/llmCalls continuam medindo a estratégia principal. Não somar estimativa com usage real. Refletor em segundo plano é separado.

Evento summarize aparece só depois do commit, com metadados de cobertura, sem texto privado. A aplicação HTTP também notifica stderr; o CLI apresenta o callback do evento sem imprimi-lo outra vez a partir do trace. Não há outbox durável após crash.

## Limites e falhas

Seu prompt foi incorporado com decisões, fatos (nomes/datas/prazos/preferências), incidentes e pendências, em tópicos telegráficos. No transporte há JSON estrito com campo summary; só o texto desse campo é persistido.

Máximo de 600 unidades UTF-16 = 150 tokens estimados por chars/4. Isso não garante 150 tokens de qualquer tokenizer. Cada atualização permite quatro blocos, payload estimado de até 6000 tokens por chamada e 30 s, dentro do limite do turno. Não há truncamento mecânico do resumo.

Erro do modelo/formato/limite mantém o estado anterior e ativa cooldown de 60 s; não tenta novamente em cada request. Erros de leitura/corrupção sem estado confiável continuam falhando em vez de inventar contexto. Logs de manutenção são sanitizados.

## Teste offline sem provedor

~~~powershell
node --import tsx specs/012-sumarizacao-historico/example.ts
npm run typecheck
npm test
~~~

A [demonstração](./example.ts) usa :memory: e fake, sem credenciais/rede. Ela verifica dez turnos, uma atualização na nona requisição, evento único e reutilização no turno seguinte. Não comprova qualidade de sumarização real.

As [evidências](./validation.md) registram 235 testes da suíte completa em Node 22 e validações direcionadas. Não foi feita chamada paga de qualidade.
