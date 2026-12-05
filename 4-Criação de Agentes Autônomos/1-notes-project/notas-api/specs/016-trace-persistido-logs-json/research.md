# Pesquisa 016 — Trace persistido e logs JSON

Data do desenho: 2026-11-02. Status: pesquisa histórica preservada; implementação técnica posterior autorizada por /speckit.implement sob P-1/P-2 e R-1. Revisões humanas pendentes; resultados em [evidências](./validation.md).

Referências: [spec](./spec.md), [plano](./plan.md), [dados](./data-model.md), [contratos](./contracts/README.md), [validação](./quickstart.md).

## 1. Consolidação histórica e inspeção local

- A [borda HTTP](../../src/http/chat-routes.ts) valida método antes do corpo; o [servidor](../../src/http/server.ts) traduz erros fora dela. Correlação precisa iniciar antes dessas validações, sem depender de input válido.
- O [grafo](../../src/graph/production-GraniteSpeechProcessor.ts) retorna deltas; exceção em ferramenta/contexto pode impedir o retorno de eventos já conhecidos. [ChatExecution](../../src/service/chat-execution.ts) só mantém o subconjunto fallback, insuficiente para o novo prefixo completo.
- [ConversationChat](../../src/service/conversation-chat.ts) confirma o par depois do runner; answer atualmente nasce antes desse append. A observação final deve distinguir candidata de resposta confirmada no serviço.
- [Resumo](../../src/service/summary-coordinator.ts) coalesce trabalho por conversa/banco e entrega event apenas ao consumidor proprietário. Callback global não oferece correlação segura por HTTP, e retorno de prepare pode ser interrompido após commit.
- [TurnModel](../../src/llm/model.ts) finaliza usage em finally; wait externo pode rejeitar primeiro em abort. Snapshot de falha deve saber que há uso pendente antes do await, sem esperar a dependência tardia.
- O [fechamento HTTP](../../src/http/server.ts) encerra conexões, e [composição](../../src/index.ts) fecha recursos em close. Finalizações de observação precisam ser drenadas antes de fechar Store próprio.

Esses pontos consolidam o estado das features 014/015, não demonstram código da 016. A função containsSecret existente é detector de padrões conhecidos, não certificação universal de texto livre sem segredos.

## 2. Pesquisa nova e fontes

Context7 resolveu Node.js e forneceu a versão `/nodejs/node/v22_20_0`, compatível com o runtime usado anteriormente pelo projeto. Consultas separadas para SQLite, lifecycle HTTP e backpressure; não confundir trechos de HTTP/2 retornados pela busca com o HTTP/1 usado na aplicação.

| Fonte primária | Uso no desenho |
| --- | --- |
| [SQLite do Node 22.20.0](https://github.com/nodejs/node/blob/v22.20.0/doc/api/sqlite.md) | DatabaseSync síncrono e statements com parâmetros vinculados; manter a base nativa existente. A consulta não provou toda a transação/DDL futura. |
| [HTTP do Node 22.20.0](https://github.com/nodejs/node/blob/v22.20.0/doc/api/http.md) | writableEnded indica end chamado; writableFinished/finish tratam flush ao sistema, sem garantir recebimento pelo cliente. Headers precisam ser definidos antes do envio. |
| [Streams do Node 22.20.0](https://github.com/nodejs/node/blob/v22.20.0/doc/api/stream.md) | write(false) admite o chunk e pede pausa até drain; não é motivo para reenviar a linha. Tratar error e callback sem rejeição não observada. |

Complementação direta na documentação oficial SQLite, porque o resultado Context7 não detalhou CHECKs/JSON/FKs:

- [Funções JSON](https://www.sqlite.org/json1.html): json_valid/json_type/json_extract sustentam validação estrutural proposta do JSON persistido. Conferir funções efetivamente embarcadas no Node 22 durante a prova inicial; não depender de funções recentes desnecessárias.
- [CREATE TABLE/CHECK](https://www.sqlite.org/lang_createtable.html): restrições devem expressar também NOT NULL e nulabilidade esperada, sem deixar comparação desconhecida passar como validação de enum obrigatório. Não planejar subqueries dentro de CHECK; usar caminhos JSON conhecidos e validação do agregado.
- [Chaves estrangeiras](https://www.sqlite.org/foreignkeys.html): habilitar enforcement por conexão; a FK de trace aponta para request, não para tabela lógica de Store externo.

Nenhuma fonte determina a política humana de payload ou gravação degradada. Não houve execução de DDL/testes/protótipo nesta fase.

## 3. Decisões e alternativas

**D-1 — Port explícito por atendimento:** permite passar captura para serviços sem expor HTTP, SQL ou stream no domínio. Rejeitado requestId global ou callback único de aplicação capturando o último usuário. AsyncLocalStorage não é necessário ao alcance atual e esconderia dependências.

**D-2 — Emissão causal única:** o dono emite ao produzir o evento; reducer/resultado só transportam. Rejeitados logar cada delta do LangGraph, revarrer trace no HTTP e deduplicar pelo JSON, que perde ocorrências legítimas iguais.

**D-3 — Snapshot final transacional:** pai/filhos confirmados juntos, com ordem por seq e save repetido idêntico como no-op. Sem INSERT OR REPLACE, append por GET ou tentativa de transação distribuída com ferramentas/histórico. Registros em execução e replay de processo morto permanecem fora de escopo.

**D-4 — Projeções distintas:** payload sanitizado sob P-1 no SQLite; somente metadados no logger. JSON.stringify de um trace não é sanitização. Política de answer condicionada a Q-1; exclusões estruturais garantem que prompt/args/headers não entrem, mas detector de segredos em texto livre só cobre padrões conhecidos. Limitação explícita para revisão; metadata_only evita esse conteúdo livre.

**D-5 — Commit antes da resposta sob P-2:** garante não preparar 200 quando save falhou, mas não garante entrega ao cliente. httpStatusKind identifica status preparado; cancelamento antes da selagem produz status nulo. Corrida depois do commit não reabre snapshot. Persistir só no finish permitiria descobrir erro de gravação depois de já enviar 200, incompatível com P-2. Exigir atualização pós-envio/entrega implicaria rever escopo e aceites.

**D-6 — Logger sem bloquear o chat:** stderr com writer injetável, fila e bytes limitados, pausa em drain, flush limitado no shutdown. Overflow/error é falha observável do sink, não motivo para refazer chat ou comprometer o Store. Sem retry de linha cujo write já foi aceito, biblioteca nova, arquivo/rotação ou destino de rede.

**D-7 — Resumo com proprietário preservado:** emitir no commit para o port proprietário ainda ativo. Shared não ganha evento duplicado; dono cancelado/selado não é reaberto nem substituído por outro requestId. Pode haver commit compartilhado posterior sem evento em snapshot já finalizado: não inventar autoria para preenchê-lo.

**D-8 — Métricas por disponibilidade:** not_started/partial/complete descrevem o que se conhece; null mantém indeterminação. Não calcular llmCalls por eventos ou toolCalls locais não medidos. Pending usage torna promptTokens desconhecido antes do await, evitando corrida de finally.

## 4. Pendências e gates

Esta seção registra os gates levantados no planejamento. As provas técnicas executadas depois do pedido de implementação estão nas [evidências](./validation.md); escolhas e revisões humanas continuam separadas.

- Q-1/Q-2 continuam sem resposta; P-1/P-2 não viraram aprovação por este planejamento.
- Revisar D-5 e seu esclarecimento na spec: finalização de processamento e entrega de rede não são o mesmo evento.
- Revisar lista de campos/limites/redação em [dados](./data-model.md), incluindo a limitação de detectar segredos em answer. Não adicionar mais conteúdo em nome de compatibilidade.
- Na implementação, provar SQLite/JSON/CHECK/FK/rollback em Node 22 antes de ativar o Store; verificar SQL direto inválido e schema já existente incompatível sem apagá-lo.
- Provar integração de abort/shutdown e proprietário de resumo, incluindo microtasks/respostas tardias; a inspeção local sozinha não assegura a captura correta.
- Campos de logs e contratos internos são novos; não existe API futura validada para criar example.ts nesta fase. Testes antigos da 015 não comprovam nada da 016.

## 5. Implementação técnica posterior

Context7 foi consultado novamente para Node 22.20.0: [DatabaseSync/prepared statements](https://github.com/nodejs/node/blob/v22.20.0/doc/api/sqlite.md) e [write/drain/erros de Writable](https://github.com/nodejs/node/blob/v22.20.0/doc/api/stream.md). O código usa essas APIs nativas, sem biblioteca nova.

A prova executável cobre JSON/CHECK/FK, rollback de filho e de commit diferido, schema repetido, reabertura e banco ocupado. DDL estático é comparado ao existente para recusar incompatibilidade sem reset; CHECKs de campos JSON são derivados de schemas estáticos, enquanto valores de request permanecem vinculados. Testes de abort/summary/HTTP validam a captura causal; não se deduz consumo de eventos nem se aguarda resultado tardio para selar o snapshot.

O exemplo do usuário acrescentou userId ao registro, após validação e projeção no serviço; logs continuam sem esse campo. A gravação independente por evento proposta no rascunho foi substituída por saveFinal transacional para satisfazer RF-13. O nó de resposta valida a candidata, o serviço confirma histórico e publica answer, e a fronteira HTTP finaliza/persiste a observação inclusive em erro/cancelamento. CLI mantém seus callbacks sem criar requests.
