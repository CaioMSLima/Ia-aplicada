# Guia de execução e validação — Grafo unificado

Data: 2026-11-01. Status: implementado e validado offline.
Referências: [plano](./plan.md), [contratos](./contracts/README.md), [tarefas](./tasks.md), [exemplo](./example.ts), [evidências](./validation.md), [checklist](./checklists/requirements.md).

## Ambiente e comandos

Node.js 22, dependências do [manifesto](../../package.json) e comandos na raiz efetiva do workspace. Não ler ou criar .env.

~~~powershell
npm run typecheck
npm test
~~~

As dependências diretas de LangChain/LangGraph estão fixadas no manifesto/lockfile. O ambiente padrão desta sessão usava Node 24; a validação final também executou os mesmos entrypoints com Node 22.20.0 oficial. Consulte os comandos e a ressalva dos exemplos globais nas [evidências](./validation.md).

## Exemplo offline disponível

~~~powershell
node --import tsx specs/014-grafo-unificado/example.ts
~~~

O exemplo usa grafo e ferramentas reais sobre SQLite :memory:, memória vazia e cliente de modelo fake. Envia strategy planExecute, verifica que o roteador não foi chamado, produz um plano, consulta serviços e conclui. São três chamadas fake e 30 tokens de usage fake acumulados. Não envia rede/credenciais reais.

Também foram executados os exemplos existentes 008 e 013. O novo exemplo foi criado somente depois de suas APIs existirem.

## Uso HTTP

Para uso real, iniciar normalmente com npm run dev e configuração OpenRouter existente. O startup pode solicitar chave de forma oculta. O modelo precisa aceitar saída estruturada JSON Schema para seleção automática. Disponibilidade de openrouter/free não é garantida.

Sem override:

~~~json
{ "userId": "operador", "message": "Liste alertas do checkout" }
~~~

Com override por turno:

~~~json
{ "userId": "operador", "message": "Revise esta conclusão e explique seus limites", "strategy": "reflect" }
~~~

Reutilizar conversationId da resposta para continuar. Se o próximo pedido omitir strategy, volta à seleção automática. Identificadores válidos: react, planExecute e reflect. Strategy inválido retorna 400; no modo local, strategy válido indisponível retorna 422.

O trace usa type route, node roteador, route efetiva e override; cada ação/observação/conclusão identifica seu nó. A justificativa pública não copia texto privado do modelo. O CLI npm run chat mostra os eventos e mantém /nova e /sair.

A rota e o motivo também estão em metrics, conforme a referência visual enviada após a implementação. Com o servidor em execução, a projeção abaixo funciona em Bash com curl/jq:

~~~bash
curl -s http://localhost:3000/chat -H 'content-type: application/json' -d '{"message":"quantos alertas críticos?","userId":"u-42"}' | jq '.metrics | {route, routeReason}'
~~~

O motivo é o mesmo texto público seguro do trace. No override, ele informa a escolha explícita do cliente.

## Verificações determinísticas

[Testes do grafo](../../src/graph/production-graph.test.ts):
- Topologia com passos reais; três rotas e três overrides.
- Plano antes da execução e revisão final sem ferramentas.
- Protocolo/IDs, autorização original e tentativa mutante consumida.
- Limites compartilhados, timeout com resultado tardio e isolamento concorrente.

[Testes do adaptador](../../src/llm/route-model.test.ts):
- SDK real com withStructuredOutput e fetch fake, corpo final e JSON Schema.
- Usage ausente, saída inválida, 429 sem retry e abort antes/durante transporte.

[Testes HTTP](../../src/http/production-graph-routes.test.ts):
- Contrato automático/override, não persistência de escolha e erros antes de efeitos.

A suíte completa passou com 294 testes em Node 22.20.0; typecheck da aplicação passou. Exemplos 008/013/014 executaram e passaram na checagem de tipos direcionada na implementação inicial. A checagem conjunta de todos os exemplos ainda acusa o rascunho preexistente da feature 002, preservado.

## Leitura das métricas e revisão

promptTokens é usage do roteador + geração, ou null quando indisponível. contextBreakdown é estimativa chars/4 do payload final. A declaração do JSON Schema entra em toolDefinitions; a chamada de roteamento não conta como ferramenta operacional. Cortes são contados uma vez; resumo/aprendizado permanecem separados.

Não existe prova de qualidade real de modelo a partir de fakes ou rollback de incidentes já executados. O código está pronto para revisão; itens humanos continuam não marcados no checklist.
