# Plano técnico 014 — Grafo unificado de produção

Data: 2026-11-01. Status: implementado e validado; revisões humanas pendentes.
Referências: [spec](./spec.md), [tarefas](./tasks.md), [pesquisa](./research.md), [dados](./data-model.md), [contratos](./contracts/README.md), [guia](./quickstart.md), [exemplo](./example.ts), [evidências](./validation.md), [checklist](./checklists/requirements.md), [constituição](../constitution.md).

## Decisões consolidadas

O pedido /speckit.implement resolveu Q-1 com react, planExecute e reflect e forneceu o caminho [src/graph/production-GraniteSpeechProcessor.ts](../../src/graph/production-GraniteSpeechProcessor.ts). A implementação preserva o modo local existente como decisão de compatibilidade: sem strategy não consulta LLM; override válido indisponível retorna 422, antes de efeitos. Isso resolve operacionalmente Q-2 sem registrar aprovação humana.

| Tema | Decisão inicial | Implementação e motivo |
| --- | --- | --- |
| Arquivo | src/graphs/production-graph.ts | Caminho exato indicado no pedido posterior |
| Estratégias | Não identificadas | react, planExecute, reflect fornecidas pelo usuário |
| Estado | Preferência por StateSchema | Annotation.Root documentado e compatível, preservando o estilo GraphState.State do exemplo |
| Adaptador | @langchain/openrouter proposto | @langchain/openai com baseURL OpenRouter: transporte injetável permite aferir payload/retries sem alterar fetch global |
| reason | Obrigatório e restrito ao catálogo no desenho inicial | Opcional como no exemplo posterior; validar texto se presente e publicar razão segura da rota |
| Nós | context/router/answer propostos | contexto/roteador/resposta, conforme o exemplo, mais passos reais de execução |
| Revisões | Pendentes | Permanecem pendentes; comando de implementação autoriza o trabalho sem representar aprovação registrada |

Dependências diretas fixadas: @langchain/langgraph 1.6.0, @langchain/core 1.3.2 e @langchain/openai 1.8.0. Engines suportam Node 22; Zod/TypeScript existentes foram preservados. V-1 foi validado por tipos e testes do SDK real com transporte fake.

## Arquitetura e fluxo

HTTP/CLI → ConversationChat → runner/preparador → Stores e serviços. Domínio sem I/O.

- [ConversationChat](../../src/service/conversation-chat.ts) valida entrada e disponibilidade antes dos efeitos, cria uma única execução, valida resultado e confirma original/answer atomicamente. Aprendizado continua após sucesso.
- [prepareChatTurn](../../src/service/chat-context.ts) preserva verificação de conversa → recall → criação quando necessária → resumo/snapshot → builder. É chamado uma vez pelo nó contexto.
- [ProductionGraph](../../src/graph/production-GraniteSpeechProcessor.ts) compila uma topologia por turno. Closures isolam medidor, autorização, IDs vistos e tentativa mutante; nenhum estado de usuário fica em singleton.
- [selectRoute](../../src/service/chat-router.ts) gera tabela do catálogo fechado e resolve automático/override.
- [StructuredRouteModel](../../src/llm/route-model.ts) usa ChatOpenAI.withStructuredOutput com JSON Schema nativo, strict e includeRaw. BaseURL fixa para OpenRouter por padrão, retries zero no modelo e cliente.

Topologia implementada:

~~~mermaid
flowchart TD
    START --> contexto --> roteador
    roteador --> react
    roteador --> planExecute
    roteador --> reflect
    react --> ferramentas
    react --> resposta
    planExecute --> executarPlano
    executarPlano --> ferramentas
    executarPlano --> resposta
    reflect --> ferramentas
    reflect --> revisar
    ferramentas --> react
    ferramentas --> executarPlano
    ferramentas --> reflect
    revisar --> resposta --> END
~~~

As arestas de roteador e ferramentas são condicionais: só um destino é executado. Depois de ferramentas, a rota original determina qual passo de modelo retomar. Não existe retorno ao roteador ou mudança de estratégia durante o turno.

## Comportamento das estratégias

- react: chamada de modelo com ferramentas; lote validado percorre ferramentas e retorna ao modelo; resposta final converge para resposta.
- planExecute: uma chamada sem ferramentas produz plano de até 4000 unidades UTF-16, com instrução de no máximo seis passos. O plano entra como mensagem assistant na trilha da execução. executarPlano usa o ciclo de ferramentas comum. O plano não concede autorização mutante.
- reflect: mesmo ciclo inicial com ferramentas para produzir um rascunho; revisar recebe base, observações e rascunho, sem ferramentas, e produz a resposta final. Uma revisão por turno, sem replay.
- resposta: emite o único evento answer sem chamada adicional de geração.

O catálogo/tabela prioriza pedido explícito de plano ou etapas dependentes; depois análise/revisão; os demais pedidos usam react. No override, a passagem por roteador emite route, mas não chama RouteModel.

## Estado e limites

Estado Annotation.Root: contexto resolvido, rota, mensagens com proveniência, lote pendente, resposta parcial, action/data e trace por deltas. Preparação transporta contexto selecionado e métricas do coordenador. O grafo não persiste estado, não usa checkpointer ou replay e não acessa SQL diretamente.

Uma ChatExecution criada pelo serviço engloba preparação, roteador, geração e ferramentas. Tetos continuam dez chamadas LLM, vinte execuções operacionais e 180 segundos. Override não consome chamada de decisão. O resumo conserva teto e métricas próprios, enquanto a espera respeita o prazo/sinal do turno.

Proteção secundária de recursão: 3 * maxLlmCalls + 10. Cada chamada de geração pode gerar no máximo uma etapa de lote de ferramentas; somam-se contexto, roteador, planejamento/revisão e resposta. O valor comporta os caminhos permitidos; o contador de chamadas interrompe antes de um ciclo ilimitado. GraphRecursionError vira ChatExecutionLimitError.

IDs duplicados são recusados antes do primeiro efeito do lote. Autorização usa a atual original e cadastro de serviços. Tentativa mutante consumida não reinicia entre nós. Checagens antes/depois de awaits impedem novos efeitos após abort; ChatExecution.wait encerra a espera mesmo se um fake ignorar o sinal.

## Medição e trace

Complemento da referência visual: o runner publica metrics.route/routeReason extraindo o próprio evento route, em vez de construir outra decisão. O formatador CLI valida e inclui esse par. Testes HTTP e dos três caminhos verificam a igualdade com o trace; casos de motivo privado/incompatível são omitidos pelo formatador.

Um ContextMeter por turno soma router + geração. O adaptador mede messages e response_format efetivamente serializados no transporte. Tabela/instrução são system; JSON Schema entra em toolDefinitions. Não serializar classes LangChain para estimar tokens. usage ausente torna promptTokens null. Cortes do builder são contados uma vez; resumo/aprendizado mantêm métricas separadas.

O schema do modelo aceita route e reason opcional. reason presente é não vazio e limitado a 240 unidades UTF-16. O trace usa uma frase pública predefinida por rota, evitando refletir informação privada de reason livre. Override tem motivo fixo. Falhas não geram fallback ou retry.

Mapeamento: summarize → contexto, route → roteador, action → react/executarPlano/reflect, observation → ferramentas, answer → resposta (ou local no modo determinístico). Callbacks do resumo e seu schema estrito foram migrados. Só o proprietário emite o evento pós-commit, uma vez.

## Compatibilidade e persistência

mode permanece local/llm; strategy/route identificam o algoritmo. A opção programática options.strategy continua sendo um objeto legado, diferente do campo HTTP. No modo LLM de produção, composição usa TurnRunner; o adaptador legado é mantido para chamadas diretas e testes, sem mascarar loops de produção.

Não há tabela/migração nova. messages guarda somente atual original e resposta final. Decisão, plano e rascunho não são persistidos como mensagens/preferência. Falha não confirma o par, mas não desfaz incidente, conversa criada ou resumo já confirmado.

## Validação e histórico

Os critérios CA-1 a CA-12 têm evidências no [relatório](./validation.md), com testes em [grafo](../../src/graph/production-graph.test.ts), [transporte](../../src/llm/route-model.test.ts) e [HTTP](../../src/http/production-graph-routes.test.ts), além das regressões existentes.

Histórico: especificação e plano iniciais mantiveram as estratégias desconhecidas; /speckit.task produziu tarefas condicionais; o pedido de implementação identificou as rotas e autorizou a execução. O desenho inicial foi atualizado nas decisões acima, sem apagar revisões pendentes ou inventar aprovação humana.

Resultado atualizado após a referência visual: 294 testes e typecheck da aplicação em Node 22.20.0. Exemplos 008/013/014 executados e tipados offline na implementação inicial. A checagem global de exemplos acusa o rascunho preexistente da feature 002, preservado. Não foram feitas chamadas reais de modelo; capacidade/qualidade de um provedor real não são comprovadas pelos fakes.
