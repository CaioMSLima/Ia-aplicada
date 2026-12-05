# Pesquisa — Sumarização incremental

Data: 2026-10-30. Estado: documental; sem implementação ou teste pago.
Referências: [plano](./plan.md), [spec](./spec.md), [contratos](./contracts/README.md).

## Base local consultada

A memória do projeto exige Node 22, TypeScript ESM strict, node:http, Zod e node:test. ConversationStore atual só expõe create/append/lastMessages/close; não há resumo, cursor nem snapshot das mensagens antigas. messages usa seq global AUTOINCREMENT, portanto diferenças entre sequências não contam mensagens de uma conversa.

ConversationChat ainda usa 12 mensagens. As features 010/011 já acrescentaram aprendizado e ContextMeter; preservá-los sem reescrever seu comportamento. OpenRouterClient tem completeStructured que devolve só o objeto, descartando usage. Novo transporte detalhado será compatível com os consumidores atuais.

## Consulta Context7

A skill context7-mcp foi consultada. resolve-library-id para OpenRouter retornou /websites/openrouter_ai (fonte oficial, reputação alta); query-docs cobriu saída estruturada e contabilização de uso.

Fontes primárias retornadas:
- [Structured Outputs](https://openrouter.ai/docs/guides/features/structured-outputs): json_schema, strict true e additionalProperties false em modelos compatíveis.
- [Provider selection](https://openrouter.ai/docs/guides/routing/provider-selection): require_parameters true limita roteamento a provedores compatíveis com parâmetros enviados; não garante suporte de qualquer modelo.
- [Chat completions](https://openrouter.ai/docs/api/api-reference/chat/create-a-chat-completion): resposta e usage; a referência admite usage opcional, portanto validar defensivamente.
- [Usage accounting](https://openrouter.ai/docs/cookbook/administration/usage-accounting): prompt_tokens/completion_tokens/total_tokens e detalhes adicionais.
- [Compact agent sessions](https://openrouter.ai/docs/cookbook/building-agents/compact-agent-sessions-with-scaledown): exemplo de compactação com instrução fixa e histórico como dados; chamadas são pagas. Usado como referência conceitual, sem adotar modelo novo do exemplo.

A documentação contém exemplos de modelos que não fazem parte deste projeto. Não foi feita seleção/migração de modelo nem consulta à chave real.

## Decisões e alternativas

| Tema | Decisão | Motivo |
| --- | --- | --- |
| Resumo | Atualização completa mesclada após lote de 8 elegíveis | Evita recomputação por request |
| Persistência | Estender ConversationStore na mesma conexão | :memory: não compartilha conexão por caminho |
| Cursor | seq real por conversa + revisão/CAS | Timestamp/UUID não garantem ordenação; seq global tem lacunas |
| Tokens | chars/4, meta 150/teto 180 estimados | Reusa medição atual sem fingir tokenizer real |
| Saída | JSON estrito com summary | Valida antes de persistir |
| Usage | Método detalhado opcional, antiga API preservada | Refletor/consolidação existentes esperam retorno cru |
| Entrada grande | Até 4 blocos de 6000 tokens estimados, commit só ao final | Limita custo sem cursor cobrindo texto omitido |
| Falha | Fallback com último estado válido e cooldown 60 s | Não chamar repetidamente em toda requisição |
| Concorrência | Coalescência no processo + CAS no banco | Não manter transação durante await |
| Evento | Callback interno pós-commit + trace do proprietário | Observável mesmo se resposta seguinte falhar |
| Janela | 8 recentes, até 7 antigas aguardando lote fora do prompt | Consequência explícita do pedido de batching |
| Desativação | Sem geração nova, cache existente reutilizável | Preserva dados sem nova chamada externa |

Foram descartadas exclusão de messages, sumarização a cada turno, uso de memórias por usuário como resumo de conversa e nova biblioteca obrigatória.

## Limitações e pendências verificáveis

Não foram executados testes/typecheck, modelos reais ou migrações nesta fase. O plano fixa limites operacionais, mas sua compatibilidade com o modelo configurado deverá ser validada na implementação. Meta de 150 tokens é aproximada; condensação pode perder detalhes e um fake não demonstra qualidade.

As barreiras de segredo herdam os padrões reconhecidos atuais e não protegem universalmente qualquer dado sensível. O evento não tem outbox e a coalescência não evita chamadas duplicadas entre processos. Store fechada, cancelamento e conflito precisam de testes com promessas controladas.

A implementação deverá confirmar todos os contratos propostos e preservar trabalho anterior no Git; nenhum estado ou revisão humana foi marcado como aprovado.

## Execução posterior

A implementação foi autorizada e validada com fakes em Node 22. O prompt final do usuário fixou teto de 150 estimados/600 caracteres, substituindo o teto preliminar de 180. Ver [evidências](./validation.md). A pesquisa acima descreve o planejamento; não constitui teste de modelo real.
