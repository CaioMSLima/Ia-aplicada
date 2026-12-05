# Pesquisa e decisões — Grafo unificado

Data: 2026-11-01. Status: decisões implementadas e verificadas com testes offline.
Referências: [plano](./plan.md), [spec](./spec.md), [dados](./data-model.md), [contratos](./contracts/README.md), [evidências](./validation.md).

## Fontes locais e histórico

A pesquisa inicial encontrou apenas [LocalChatResponder](../../src/service/local-chat-responder.ts) e [LlmChatStrategy](../../src/service/llm-chat-strategy.ts), sem grafo ou LangChain no manifesto. O serviço e o loop criavam execuções separadas. O cliente próprio oferecia completeStructured, não withStructuredOutput. Essas constatações motivaram as pendências Q-1/Q-2 e o gate V-1; não eram prova de que três estratégias já existissem.

O pedido posterior /speckit.implement identificou react, planExecute e reflect, forneceu o caminho atual e autorizou a implementação. A compatibilidade local foi preservada como decisão técnica; nenhum item de revisão humana foi marcado.

## Pesquisa nova via Context7

A skill Context7 foi lida e usada. Resolução inicial de LangGraph.js e LangChain.js; fontes JavaScript oficiais escolhidas pela reputação e cobertura. Consultas separadas para grafo, structured output e transporte OpenAI compatível.

| Fonte oficial | Evidência usada |
| --- | --- |
| [Graph API](https://docs.langchain.com/oss/javascript/langgraph/graph-api) | addConditionalEdges, limites de recursão e tratamento de GraphRecursionError |
| [Uso da Graph API](https://docs.langchain.com/oss/javascript/langgraph/use-graph-api) | Annotation.Root com estado tipado, reducers e nós/arestas |
| [Modelos](https://docs.langchain.com/oss/javascript/langchain/models) | withStructuredOutput e includeRaw, saída validada e acesso a uso do provedor |
| [Integração OpenRouter](https://docs.langchain.com/oss/javascript/integrations/chat/openrouter) | JSON Schema nativo e strict; possibilidade de fallback de extração por capacidade |
| [Integração OpenAI](https://docs.langchain.com/oss/javascript/integrations/chat/openai), [provedores](https://docs.langchain.com/oss/javascript/concepts/providers-and-models) | baseURL e opções de cliente para endpoints compatíveis; limites de campos específicos de terceiros |

As APIs foram conferidas também nos tipos/fontes dos pacotes efetivamente instalados. Não se presume que uma consulta documental fixe a versão instalada.

## V-1: resultado executável

Versões diretas fixadas em [package.json](../../package.json) e [lockfile](../../package-lock.json):
- @langchain/langgraph 1.6.0: engines Node >=18; peer Zod aceita Zod 4 e core compatível.
- @langchain/core 1.3.2: engines Node >=20.
- @langchain/openai 1.8.0: integração instalada e tipada com Node 22/ESM strict e Zod existentes.

A tentativa inicial com @langchain/openrouter 0.4.21 foi substituída antes da entrega: sua implementação usava fetch global sem opção de transporte injetável. ChatOpenAI com baseURL OpenRouter oferece configuração de fetch injetável, mantendo o método real withStructuredOutput e permitindo observar o corpo final sem alterar estado global. O pacote descartado não permanece como dependência direta ou implementação alternativa.

[route-model.test.ts](../../src/llm/route-model.test.ts) exercita o SDK real com fetch fake: endpoint Chat Completions, provider.require_parameters, JSON Schema/strict, as três rotas, corpo medido, raw/parsed, usage ausente, saída inválida, 429 sem retry e cancelamento. Esses testes concretizam V-1, sem chamada real ao provedor.

## Decisões e trade-offs preservados

| Decisão | Resultado e motivo |
| --- | --- |
| Grafo com passos reais | react/executarPlano/reflect chamam modelo; ferramentas é nó explícito; revisão e planejamento têm nós próprios |
| Preparação comum | Extraída para prepareChatTurn e chamada dentro de contexto; sem nó vazio ou dupla poda |
| Sessão compartilhada | Uma execução e medidor por turno; closures por grafo isolam autorização, IDs e tentativa mutante |
| Schema e erro | Uma decisão, sem retry/fallback; saída inválida gera 502 sanitizado |
| reason público | O exemplo tornou reason opcional; texto livre validado não é publicado, usando frase segura por rota |
| Medição | Captura messages/response_format finais, sem serializar classes internas; usage permanece separado |
| Modo local | Sem LLM/credencial; override válido indisponível retorna 422 antes dos efeitos |
| Persistência | Sem checkpointer, replay, tabelas novas ou decisões gravadas como preferência |

A tabela do prompt é gerada de um catálogo imutável tipado pelos três IDs. Prioridade: plano/sequência dependente, depois análise/revisão, caso restante react. Essa regra é uma instrução do modelo, não garantia de qualidade semântica real.

## Limites atuais

Complemento após referência visual: o contrato acrescenta metrics.route e metrics.routeReason a partir do evento route já produzido. Não foi necessária nova pesquisa de biblioteca: trata-se de projeção e validação de dados próprios. Dois testes novos do formatador e assertivas HTTP/grafo verificam consistência e ausência de motivo privado; suíte atual totaliza 294 testes.

Uma chamada extra de roteamento consome orçamento e latência; override dispensa essa chamada. Planejamento e revisão também consomem chamadas, sem aumentar os tetos existentes.

O modelo configurado precisa suportar JSON Schema. openrouter/free não garante disponibilidade/capacidade. Não houve avaliação real de qualidade ou benchmark pago.

As primeiras tentativas de shell falharam no preparo do sandbox; comandos executaram após autorização de escalonamento. Validação final usou Node 22.20.0 oficial com SHA-256 conferido. Executável temporariamente renomeado provocou avisos SQLite distintos nos testes legados; repetir com node.exe padrão resolveu sem mudar o filtro/testes.

A validação conjunta de exemplos detecta o rascunho preexistente da [feature 002](../002-persistencia-json-cli/example.ts), preservado. Exemplos afetados 008/013/014 foram executados e tipados separadamente. Resultados e comandos estão no [relatório](./validation.md).
