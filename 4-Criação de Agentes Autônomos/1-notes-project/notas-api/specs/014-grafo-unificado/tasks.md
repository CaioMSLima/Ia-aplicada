# Tarefas 014 — Grafo unificado de produção

Data: 2026-11-01.
Status: implementado e validado em 2026-11-01 por solicitação /speckit.implement. As 21 tarefas comuns e três tarefas específicas foram concluídas; revisões humanas permanecem pendentes. Ver [evidências](./validation.md).

Referências: [especificação](./spec.md), [plano](./plan.md), [pesquisa](./research.md), [modelo de dados](./data-model.md), [contratos](./contracts/README.md), [guia](./quickstart.md), [checklist](./checklists/requirements.md), [constituição](../constitution.md).

## Condições e histórico da lista

Cada item é uma entrega prevista para um commit, com dependências e critério de pronto. Testes da lógica alterada pertencem ao mesmo commit da implementação; as tarefas de integração acrescentam verificações entre componentes. As caixas foram atualizadas após typecheck, 292 testes em Node 22 e exemplos afetados validados.

- **Q-1 resolvida:** o usuário identificou react, planExecute e reflect no pedido de implementação.
- **Q-2 resolvida na implementação autorizada:** preservar local sem LLM; override válido indisponível retorna 422. Decisão técnica de compatibilidade, sem registrar aprovação humana.
- **H-1 histórico de revisão:** as revisões humanas continuam pendentes. A ordem expressa de implementação autorizou avançar sem marcar esses itens como revisados.
- **A-1 satisfeita:** /speckit.implement autorizou as alterações, instalação de dependências e validações necessárias, com aprovações de ferramenta quando exigidas.
- **S-1 resolvido:** desdobrado em T014-S01, T014-S02 e T014-S03, implementadas e validadas abaixo.

Os itens T014-01 a T014-03 registram as pendências documentais. A implementação foi autorizada expressamente em A-1; revisões humanas permanecem separadas. O catálogo usa os três IDs confirmados, sem rotas fictícias.

## Fechamento de escopo e contratos

- [x] T014-01 — Registrar a identificação humana das três estratégias e encerrar Q-1.
  Dependências satisfeitas: nomes fornecidos pelo usuário no pedido /speckit.implement.
  Entrega: atualizar [spec](./spec.md), [pesquisa](./research.md) e [dados](./data-model.md) com identificadores estáveis, finalidade, comportamento, existência ou necessidade de implementação de cada estratégia.
  Pronto: há exatamente três estratégias identificadas e uma tabela de seleção com condições, sinais, desempate e escolha para ausência de sinais; a fonte da decisão está registrada, sem inventar resposta humana. Revisão continua separada.

- [x] T014-02 — Fechar a política de disponibilidade por modo e a semântica de mode.
  Dependências satisfeitas: T014-01 e autorização A-1; política local concretizada conforme o plano, sem alegar aprovação humana.
  Entrega: alinhar [spec](./spec.md), [plano](./plan.md), [dados](./data-model.md) e [contratos](./contracts/README.md) para pedidos com/sem strategy em local/llm; confirmar ou substituir explicitamente a proposta 422.
  Pronto: matriz sem células ambíguas, domínio inválido distinto de estratégia indisponível e comportamento sem credencial definido; nenhum override é silenciosamente ignorado. Cobre RF-9 a RF-12 e compatibilidade de CA-12.

- [x] T014-03 — Completar os mapas das estratégias e inserir suas tarefas atômicas.
  Dependências: T014-01 e T014-02. Mapas e comportamentos concretizados no plano atualizado e nas tarefas T014-S01 a T014-S03.
  Entrega: atualizar [plano](./plan.md), [dados](./data-model.md), [contratos](./contracts/README.md) e este documento com nós/arestas, eventos próprios, entradas/saídas e condições de término de cada estratégia. Inserir tarefas específicas com IDs novos e únicos, uma por passo ou mudança que caiba em um commit, cada qual com dependências e teste de comportamento.
  Pronto: os três caminhos têm decomposição concreta; limites de ciclos e recursionLimit são derivados dos caminhos e limites globais; S-1 é substituído nos dependentes pelos IDs reais. Registrar frases públicas de reason e revisar sua coerência com a tabela. Cobre a lacuna de CA-1; este item documental não implementa os três algoritmos.

## Compatibilização e contratos internos

- [x] T014-04 — Resolver V-1 com versões fixadas e uma prova offline do adaptador real.
  Dependências: T014-03, A-1. Estado: validada; versões finais e alternativa de adaptador registradas na pesquisa.
  Entrega: compatibilizar os três pacotes propostos com Node 22/ESM strict/Zod 4, atualizar [manifesto](../../package.json) e [lockfile](../../package-lock.json) e adicionar uma prova isolada com node:test/tsx. Registrar evidências e versões na [pesquisa](./research.md).
  Pronto: engines/peers/imports conferidos; StateGraph/StateSchema/runtime context tipam corretamente; withStructuredOutput real entrega raw/parsed com JSON Schema; transporte fake comprova uma tentativa, abort, erros sanitizáveis e usage. Typecheck e testes da prova passam sem rede/credencial. Se inviável, registrar incompatibilidade e revisar o plano antes de integrar.

- [x] T014-05 — Implementar o domínio fechado de roteamento e a validação do catálogo.
  Dependências: T014-03, T014-04, A-1.
  Entrega: novo src/domain/chat-routing.ts com IDs confirmados, decisão e erro de indisponibilidade conforme Q-2; catálogo de serviço com descrições, razões públicas e destinos reais. Manter domínio puro.
  Pronto: catálogo estático imutável tipado pelos três IDs, sem configuração externa; testes conferem paridade/tabela e rejeitam campos extras, valores fora do domínio e reason presente inválido. Node e responsabilidade do evento são validados. A mesma fonte fornece IDs para entrada, decisão e tabela; não aceitar aliases/coerção. Cobre RF-5 a RF-8 e RF-10.

- [x] T014-06 — Introduzir a sessão de turno e o contrato do runner.
  Dependências: T014-04, A-1.
  Entrega: estender [contratos internos](../../src/service/chat-contracts.ts) e [execução](../../src/service/chat-execution.ts) para transportar execução, medidor, autorização, IDs vistos e tentativa mutante consumida em uma sessão por turno; preservar o caminho legado até a migração.
  Pronto: testes de sessão demonstram limites compartilhados, propriedade única do encerramento e isolamento de duas instâncias. Sem contador/timer novo por nó; interfaces não expõem recursos internos em HTTP. Cobre RF-19/RF-20.

- [x] T014-07 — Extrair a preparação comum de contexto sem alterar seus efeitos.
  Dependências: T014-06, A-1.
  Entrega: novo src/service/chat-context.ts a partir de [ConversationChat](../../src/service/conversation-chat.ts), retornando conversationId, StrategyInput e resultado da sumarização; migrar o consumidor atual para o colaborador.
  Pronto: testes demonstram a ordem atual de verificação de conversa, recall, criação quando necessária, resumo/snapshot e builder; preparação única, atual intacta, métricas de seleção/cortes inalteradas e nenhuma dupla poda. Cobre RF-3 e CA-8.

- [x] T014-08 — Acrescentar node aos eventos existentes e route ao domínio do trace.
  Dependências: T014-03, T014-05, A-1.
  Entrega: atualizar [trace](../../src/domain/llm.ts), [schema de resumo](../../src/domain/conversation-summary.ts), produtores existentes, [coordenador](../../src/service/summary-coordinator.ts), callbacks, fakes e exemplos afetados no mesmo commit coerente.
  Pronto: testes validam NodeId e associação evento/nó, preservam callIds/campos existentes, rejeitam node ausente ou desconhecido e mantêm summarize somente pós-commit para o proprietário. Atualizar exemplos apenas com APIs existentes nesse ponto. Cobre RF-13 a RF-17 e parte de CA-7/CA-8.

## Roteador e métricas

- [x] T014-09 — Implementar RouteModel com withStructuredOutput no adaptador de produção.
  Dependências: T014-04, T014-05, T014-06, A-1.
  Entrega: novo src/llm/route-model.ts, com dependências injetáveis, configuração já resolvida, schema confirmado e normalização de raw/parsed/usage. Reutilizar a decisão de biblioteca validada em V-1.
  Pronto: transporte fake inspeciona JSON Schema nativo, strict e uma chamada por decisão; parsed null, saída inválida, falha HTTP e abort são tratados sem retry/fallback. Não registrar raw/prompt/segredo nem alterar os clientes de geração/resumo/aprendizado. Cobre RF-5/RF-8 e CA-3.

- [x] T014-10 — Instrumentar o payload final do roteador e integrar sua medição à sessão.
  Dependências: T014-06 e T014-09, A-1.
  Entrega: adaptar o RouteModel e [medidor](../../src/context/tokens.ts) para fontes da base, instrução/tabela em system e definição estruturada em toolDefinitions, conforme serialização comprovada em V-1.
  Pronto: testes com captura do corpo final comparam custos serializados, demonstram soma com geração, null quando falta usage e ausência de dupla contagem. Preservar fórmula das definições operacionais e métricas separadas de resumo/aprendizado. Cobre RF-21 e CA-10.

- [x] T014-11 — Implementar o serviço de roteamento automático e override.
  Dependências: T014-05, T014-06, T014-08, T014-09 e T014-10, A-1.
  Entrega: novo src/service/chat-router.ts com tabela gerada do catálogo, política confirmada, base selecionada e emissor de route.
  Pronto: testes inspecionam as três linhas/tabela/política; automático usa uma decisão válida e override de cada rota não chama RouteModel. Emitir um único route com rota efetiva, node router, motivo público e override correto. Erros não executam estratégia; contexto hostil não altera regras. Cobre CA-2 a CA-4 e RF-7/RF-17.

## Estratégias específicas — desdobramento de T014-03

- [x] T014-S01 — Implementar o ciclo ReAct por nós reais e ferramentas compartilhadas.
  Dependências: T014-06, T014-08, T014-12 e A-1.
  Entrega: react alterna chamadas de modelo e ferramentas até obter resposta, compartilhando execução, autorização original, IDs vistos e tentativa mutante.
  Pronto: testes percorrem consultas, rejeições, ID duplicado, uma tentativa mutante e limites, com protocolo assistant/tool preservado. Não chamar o loop legado inteiro em um nó opaco. Cobre CA-1, CA-7, CA-9 a CA-11.

- [x] T014-S02 — Implementar planejamento antes da execução.
  Dependências: T014-S01 e A-1.
  Entrega: planExecute gera plano sem ferramentas e executarPlano retoma o ciclo operacional com esse plano na trilha.
  Pronto: teste prova que o plano precede efeitos, usa zero definições operacionais, rejeita resultado inválido e não concede autorização de mutação. Cada chamada entra no mesmo orçamento. Cobre CA-1, CA-8 a CA-10.

- [x] T014-S03 — Implementar rascunho e revisão final limitada.
  Dependências: T014-S01 e A-1.
  Entrega: reflect produz rascunho com ferramentas quando necessário; revisar devolve uma resposta final sem ferramentas, usando evidências do turno.
  Pronto: testes mostram rascunho antes da revisão, ausência de execução operacional na revisão e resposta final única. Saída inválida falha sem replay. Cobre CA-1, CA-7, CA-9 e CA-10.

## Grafo e integração do serviço

- [x] T014-12 — Criar o esqueleto do StateGraph e os nós comuns.
  Dependências: T014-03, T014-04, T014-06, T014-07, T014-08 e T014-11, A-1.
  Entrega: novo src/graphs/production-graph.ts com context, router, estado efêmero e deltas de trace; testar arestas com passos fake de teste derivados do catálogo confirmado.
  Pronto: contexto precede roteamento, uma aresta é escolhida, estado/sessão não são globais e deltas não se duplicam. Sem checkpointer, fan-out, replay ou retries. Este esqueleto não é ligado ao tráfego de produção e não satisfaz sozinho RF-1/RF-4.

- [x] T014-13 — Conectar os nós reais das três estratégias ao grafo de produção.
  Dependências: T014-12, T014-S01, T014-S02, T014-S03 e A-1. Dependência S-1 original resolvida.
  Entrega: registrar no grafo os passos já implementados/testados nas tarefas específicas, seus destinos e condições de término. O escopo deste commit é a ligação dos passos, não a implementação agregada dos três algoritmos.
  Pronto: testes percorrem cada caminho completo, visitam somente a estratégia escolhida, preservam protocolo de ferramentas/IDs/autorização/tentativa mutante nos ciclos e convergem a uma conclusão comum. Não encapsular um loop opaco em ChatStrategy.run. Cobre CA-1, CA-7 e CA-9.

- [x] T014-14 — Implementar conclusão única e confirmação do turno no serviço.
  Dependências: T014-06, T014-07, T014-08 e T014-13, A-1.
  Entrega: nó answer e adaptação de [ConversationChat](../../src/service/conversation-chat.ts) para chamar TurnRunner com sessão única, validar resultado/trace e persistir o par original/answer, agendando aprendizado como hoje.
  Pronto: testes demonstram answer único e coerente com trace, nenhuma chamada adicional de geração só para concluir, nenhum append em falha e nenhum texto do roteador no histórico. Resumo já confirmado e efeitos de ferramentas mantêm a semântica existente. Cobre CA-7/CA-8 e RF-18/RF-22.

- [x] T014-15 — Compor grafo, modo local e injeção programática.
  Dependências: T014-02, T014-05 e T014-14, A-1.
  Entrega: atualizar [composição](../../src/chat-application.ts) e configuração necessária para instanciar o grafo com dependências resolvidas, preservar local conforme Q-2 e migrar o uso programático de options.strategy sem confundi-lo com a string HTTP.
  Pronto: testes de composição exercitam llm/local e seam fake; configuração inválida falha antes de abrir recursos e recursos próprios são fechados corretamente. Local sem estratégia explícita não instancia cliente LLM ou exige chave; a disponibilidade interna do runner corresponde à matriz confirmada. As entradas públicas com override serão verificadas em T014-16. Cobre RF-12/RF-22 e compatibilidade de CA-12.

## Bordas e validação integrada

- [x] T014-16 — Expor strategy opcional no contrato HTTP e traduzir erros.
  Dependências: T014-05, T014-08 e T014-15, A-1.
  Entrega: estender [entrada de conversa](../../src/domain/conversation.ts), [rota](../../src/http/chat-routes.ts) e [tradução de erros](../../src/http/errors.ts), incluindo a decisão Q-2.
  Pronto: testes HTTP verificam automático, override de cada rota, 400 para desconhecido/vazio/null/tipo incorreto antes de recall/criação/modelo e erros 502/422/504 existentes. Um turno sem strategy após override volta ao automático. Cobre CA-3 a CA-6 e CA-12.

- [x] T014-17 — Atualizar a apresentação CLI de trace e métricas.
  Dependências: T014-08, T014-10 e T014-15, A-1.
  Entrega: adaptar [chat-cli.ts](../../src/chat-cli.ts) e [formatador de métricas](../../src/chat-metrics.ts) para apresentar os eventos route/node e métricas preservadas, sem novo comando de seleção.
  Pronto: testes de saída demonstram rota/motivo público/override e node, consumo real ou null separado de chars/4 e summarize sem duplicação entre callback/trace. Não imprimir raw, contexto ou chave. Cobre RF-17/RF-22 e CA-12.

- [x] T014-18 — Verificar guardrails, contexto e persistência nos caminhos integrados.
  Dependências: T014-13, T014-14 e T014-16, A-1.
  Entrega: testes de integração com Store :memory:, embedder/roteador/modelos fake para os três caminhos e para a troca de estratégia entre turnos.
  Pronto: provar cortes por seção e atual única nos payloads, protocolo assistant/tool íntegro, tentativa mutante/IDs preservados e escrita apenas com autorização atual; histórico/memórias não autorizam efeito. Resumo compartilhado não duplica eventos; decisão/override não persistem como preferência. Cobre CA-6 a CA-9.

- [x] T014-19 — Verificar limites, cancelamento e isolamento entre turnos.
  Dependências: T014-10, T014-13 e T014-15, A-1.
  Entrega: testes com relógio/transporte fake e dois turnos concorrentes; tradução do limite de recursão e ajustes restritos se os testes revelarem falhas.
  Pronto: router + geração respeitam dez chamadas, ferramentas respeitam vinte e prazo inclui preparação; override economiza a chamada de decisão. Abort durante recall/router/ferramentas encerra a espera e impede novos efeitos, inclusive após resposta tardia. Nenhuma mistura de trace/transcript/autorizações/contadores e nenhum retry oculto. Cobre CA-10/CA-11.

## Documentação e evidências finais

- [x] T014-20 — Atualizar documentação e exemplos para os contratos implementados.
  Dependências: T014-16, T014-17, T014-18 e T014-19, A-1.
  Entrega: sincronizar [README](../../README.md), [spec](./spec.md), [plano](./plan.md), [pesquisa](./research.md), [dados](./data-model.md), [contratos](./contracts/README.md) e [guia](./quickstart.md), preservando histórico, revisões e pendências reais.
  Pronto: documentar IDs reais, tabela/política, mode/strategy, custos do roteador, disponibilidade local e erros; migrar exemplos existentes afetados e executá-los offline. Criar example.ts desta feature somente se útil após as APIs existirem e validá-lo; caso não criado, registrar a decisão. Nenhum roteiro futuro é descrito como implementado sem evidência.

- [x] T014-21 — Executar a regressão e registrar evidências para revisão final.
  Dependências: T014-20, A-1.
  Entrega: executar npm run typecheck e npm test na raiz com Node 22, além dos exemplos aplicáveis; criar validation.md com comandos/resultados reais e atualizar [checklist](./checklists/requirements.md) e progresso desta lista.
  Pronto: verificações passam sem rede/credenciais para os fakes, CA-1 a CA-12 têm evidência rastreável e links locais não estão quebrados. Não herdar a contagem de testes da feature 013, declarar qualidade real de modelo por fake ou marcar revisão humana final automaticamente.

## Cobertura dos critérios de aceite

| Aceite | Tarefas principais |
| --- | --- |
| CA-1 | T014-03, T014-S01, T014-S02 e T014-S03, T014-12, T014-13 |
| CA-2 | T014-05, T014-09, T014-11 |
| CA-3 | T014-09, T014-11, T014-16 |
| CA-4 | T014-11, T014-13, T014-16 |
| CA-5 | T014-05, T014-16 |
| CA-6 | T014-16, T014-18 |
| CA-7 | T014-08, T014-12, T014-13, T014-14, T014-17 |
| CA-8 | T014-07, T014-08, T014-14, T014-18 |
| CA-9 | T014-06, T014-S01, T014-S02 e T014-S03, T014-13, T014-18 |
| CA-10 | T014-04, T014-06, T014-09, T014-10, T014-19 |
| CA-11 | T014-04, T014-06, T014-13, T014-19 |
| CA-12 | T014-15 a T014-21 |

RF-1 a RF-23 são tratados pelos critérios de aceite correspondentes e pelos vínculos acima. Cobertura prevista não é evidência de teste executado.

## Histórico e estado final desta fase

Na especificação e no planejamento, este documento era um marcador sem tarefas. O pedido /speckit.task autorizou a decomposição condicional acima, mantendo os documentos anteriores como referência e sem resolver Q-1/Q-2 por inferência.

A ordem posterior /speckit.implement identificou as três estratégias e autorizou concretizar as tarefas. Há 21 tarefas comuns e três específicas concluídas após validação. Foram implementados grafo, contratos, transporte, testes e exemplo real offline. Nenhuma revisão humana foi marcada.

## Evidências de conclusão

- [x] T014-22 — Publicar rota e motivo nas métricas conforme referência visual.
  Dependências: T014-11, T014-14, T014-16 e T014-17.
  Entrega: metrics.route/routeReason projetados do evento route, formatador CLI com validação do par e documentação de uso com jq.
  Pronto: os três caminhos e overrides preservam igualdade entre metrics e trace; CLI exibe os motivos públicos válidos e omite pares ausentes/incoerentes/privados. Typecheck e 294 testes passaram no Node 22.20.0. Cobre RF-24 e CA-13, sem chamada adicional ao modelo.

A referência visual posterior acrescentou uma tarefa à entrega inicial: 25 tarefas técnicas/documentais concluídas; revisões humanas continuam pendentes. As evidências abaixo de 292 testes pertencem à validação inicial; o resultado atual de 294 consta no relatório.

Ver [validation.md](./validation.md): aplicação tipada e 292 testes passando em Node 22.20.0; exemplos 008/013/014 executados e tipados. A checagem global dos exemplos encontra o rascunho preexistente da feature 002, preservado e registrado como limitação externa ao escopo desta feature. As descrições originais foram mantidas com as dependências resolvidas e as decisões substituídas indicadas no plano/pesquisa.
