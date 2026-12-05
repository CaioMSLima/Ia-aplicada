# Dados e invariantes — Grafo unificado

Data: 2026-11-01. Status: implementado, sem tabelas/migrações novas.
Referências: [plano](./plan.md), [spec](./spec.md), [contratos](./contracts/README.md), [evidências](./validation.md).

## Domínio fechado

[chat-routing.ts](../../src/domain/chat-routing.ts) define:
- StrategyId: react, planExecute ou reflect.
- NodeId: contexto, roteador, react, planExecute, executarPlano, reflect, revisar, ferramentas, resposta ou local.
- routerSchema: objeto estrito com route obrigatório e reason opcional. Quando presente, reason é texto aparado, não vazio, até 240 unidades UTF-16.
- Razões públicas fixas por rota e motivo fixo para override.

O [catálogo de serviço](../../src/service/chat-router.ts) é imutável e tipado por todos os StrategyId. Não é configuração externa. STRATEGY_IDS fornece a ordem da tabela; a tipagem exige os três registros e testes conferem a paridade. Não há parser de catálogo dinâmico ou rota provisória.

## Entrada

[ChatInput](../../src/domain/conversation.ts) mantém userId/message/conversationId e acrescenta strategy opcional pelo mesmo enum. Objeto estrito, sem coerção. Null, vazio, tipo incorreto e identificador desconhecido geram validação 400. Campos internos não podem vir de HTTP.

Strategy válido num caminho sem TurnRunner gera ChatStrategyUnavailableError antes de recall/criação. O modo local continua sem LLM. A atual validada original é preservada para autorização, preparação e persistência.

## Estado do grafo

[GraphState](../../src/graph/production-GraniteSpeechProcessor.ts) usa Annotation.Root:

| Campo | Conteúdo |
| --- | --- |
| context | PreparedChatTurn ou null antes de contexto |
| route | StrategyId, decidido pelo roteador antes do caminho escolhido |
| messages | Base preparada e trilha assistant/tool com proveniência |
| pending | Lote de ToolCall validado |
| answer | Resposta parcial/final ou null |
| action/data | Última ação operacional bem-sucedida e seus dados |
| trace | Deltas concatenados uma única vez |

PreparedChatTurn contém conversationId, StrategyInput e PreparedSummary. Dependências de rede/Store, execução, medidor, IDs vistos, autorização e tentativa consumida ficam nas closures da invocação. A topologia é compilada por turno; não há singleton mutável de usuário.

Transições: contexto → roteador → um caminho de estratégia → resposta → confirmação no serviço. Ciclos de ferramentas retornam à estratégia original. Falha encerra, sem selecionar outra rota ou reproduzir efeitos.

## Trace

| Evento | Campos principais | node |
| --- | --- | --- |
| route | route, reason público, override booleano | roteador |
| action | callId, tool | react, executarPlano ou reflect |
| observation | callId, tool, status, code opcional | ferramentas |
| answer | content | resposta; local no modo determinístico |
| summarize | conversationId, revision, throughSeq, messageCount, estimatedSummaryTokens | contexto |

Schemas rejeitam node ausente ou incompatível com a responsabilidade do evento. O modelo não fornece node/override. Route/answer são únicos no caminho de produção e a observação preserva o callId da ação. Summarize continua pós-commit e só pertence ao pedido proprietário.

reason livre não é publicado no trace: route determina uma justificativa aprovada; override usa “Estratégia escolhida explicitamente pelo cliente.”. O campo optional do modelo não torna reason público opcional.

## Medição

metrics.route contém StrategyId e metrics.routeReason contém o motivo público do evento route. A projeção deriva do próprio trace validado, garantindo consistência no automático/override. routingMetricsSchema valida o par antes da apresentação CLI e recusa motivos privados ou incompatíveis. Modo local sem roteamento não ganha campos artificiais.

As fontes existentes em [tokens.ts](../../src/context/tokens.ts) permanecem. Roteador usa as seções selecionadas da base mais instrução/tabela em system. A definição estruturada response_format é contada em toolDefinitions pelo JSON final completo, incluindo name/strict/schema.

Planejamento, rascunho e protocolo de ferramentas acrescentados à trilha são toolMessages. O prompt específico de planejar/revisar é system. Uso real permanece separado: promptTokens soma usage de roteamento/geração e vira null se alguma chamada não informar contagem válida. llmCalls inclui cada uma dessas chamadas. toolCalls conta execuções operacionais, não o schema estruturado.

historyMessages/recalledMemories refletem seleção; contextPruning é calculado uma vez. Resumo e aprendizado conservam métricas/orçamentos próprios. Tetos globais de execução: 10 chamadas, 20 ferramentas e 180 segundos.

## Persistência

Nenhuma preferência de rota, plano, rascunho ou decisão é gravada no histórico. O serviço confirma apenas atual original/answer após resultado válido. Memórias e resumos usam suas Stores atuais. Resumo previamente confirmado e efeitos operacionais não são desfeitos pela falha de uma geração posterior.

## Histórico

O desenho inicial não tinha identificadores confirmados e propunha reason obrigatório/restrito ao catálogo. O pedido de implementação forneceu as três estratégias e reason opcional; o schema foi ajustado e a projeção pública continua segura. Q-1 e Q-2 estão resolvidas operacionalmente; revisões humanas continuam pendentes.
