# Tarefas — Conversa persistente

Data: 2026-10-26.
Status: T001–T009 concluídas após solicitação explícita /speckit.implement. Revisões humanas permanecem pendentes. O roteiro original abaixo é preservado; os ajustes de contrato e evidências finais constam ao final.

Referências: [spec](./spec.md), [plano](./plan.md), [pesquisa](./research.md), [modelo de dados](./data-model.md), [contratos](./contracts/README.md), [guia](./quickstart.md), [checklist](./checklists/requirements.md), [constituição](../constitution.md).

## Regras de execução

Cada tarefa deve caber em um commit com seus testes pertinentes; este documento não solicita criar commits. Executar na ordem das dependências. Não iniciar implementação automaticamente com este pedido. Registrar evidências reais ao concluir itens e preservar pendências de revisão.

Arquivos novos citados abaixo são caminhos propostos relativos à raiz, ainda não entregues. Não adicionar dependências, integração real de LLM, endpoints extras ou mudanças no MCP/CLI. Não ler .env nem usar o banco pessoal nos testes.

## Preparação e contratos

- [ ] **T001 — Definir domínio e contratos tipados.**
  - Dependências: nenhuma tarefa técnica; observar revisões de fase pendentes.
  - Entregáveis propostos: src/domain/conversation.ts, src/domain/conversation.test.ts, src/store/conversation-store.ts e src/service/chat-contracts.ts.
  - Implementar tipos Conversation, StoredMessage, ContextMessage e TurnMessages; interfaces ConversationStore, ChatContext, ChatResponder, ResponderAnswer, ConversationAnswer e ChatHandler conforme [contratos](./contracts/README.md).
  - Criar schemas Zod e erros ConversationNotFoundError/ConversationStorageError sem I/O. message com trim e 1–2000 caracteres; conversationId UUID opcional, rejeitando null, vazio e formato inválido; corpo estrito. Definir limite positivo seguro e tupla user/assistant.
  - Validar resposta mínima do respondedor: answer não vazia sem truncar/podar conteúdo, action string ou null, mode local, data presente permitindo null. Não aplicar limite da mensagem do usuário ao assistente.
  - Testes: entradas válidas/invalidas, chaves extras, papéis/tupla, limite inválido e resposta sem data. Conferir API de UUID na versão instalada, usando fontes da [pesquisa](./research.md).
  - Conclusão: tipos compilam; schemas distinguem ausência de null e erros não expõem SQL/caminhos.
  - Rastreabilidade: RF-1, RF-4, RF-7, RF-8; CA-1, CA-6, CA-8.

## Persistência

- [ ] **T002 — Criar esquema e ciclo de vida da Store SQLite.**
  - Dependências: T001.
  - Entregáveis propostos: src/store/conversation-schema.ts, src/store/sqlite-conversation-store.ts e src/store/sqlite-conversation-store.test.ts.
  - Criar conversations, messages e índice conforme [modelo](./data-model.md), com inicialização idempotente em transação curta e foreign_keys ativo.
  - Suportar caminho explícito e conexão DatabaseSync externa para testes; conexão própria fechada em falha de construção e close idempotente. Conexão externa permanece aberta sob responsabilidade do chamador.
  - Implementar create com UUID e timestamp; manter relógio/gerador substituíveis para cenários determinísticos. Implementar lastMessages distinguindo conversa vazia de inexistente, consulta parametrizada DESC LIMIT e reversão cronológica.
  - Testes :memory: por teste: criação, IDs distintos, vazio versus inexistente, limites inválidos, esquema reinicializável, conexão externa preservada e falha de inicialização. Usar DDL compartilhado para provar CHECK de role e foreign key, sem duplicar esquema nos testes.
  - Conclusão: operações de leitura/criação e fechamento atendem contrato; nenhuma tabela/seed operacional é alterada.
  - Rastreabilidade: RF-1, RF-2, RF-9; CA-4 a CA-7.

- [ ] **T003 — Implementar append atômico e provar janela/ordem.**
  - Dependências: T002.
  - Entregáveis: completar Store e testes propostos em T002.
  - Validar par completo e conversa antes de inserir; usar BEGIN IMMEDIATE, INSERT user, INSERT assistant e COMMIT. Reverter falhas após BEGIN, preservando erro de domínio apropriado.
  - Gerar identidades de mensagens, persistir conteúdo/instante e mapear linhas por schemas. Ordenar por seq, independente de timestamp.
  - Testes: par em ordem, isolamento de conversas intercaladas, timestamps iguais, últimas 12 dentre 16 anteriores sem apagar as 16 e leitura com limite maior para conferir retenção.
  - Com DatabaseSync externo em :memory:, instalar trigger que falha apenas no INSERT de assistant; comprovar que user foi revertido, histórico anterior preservado e conexão utilizável após remover trigger. Testar append para UUID inexistente sem escrita.
  - Conclusão: persistência confirma ambos ou nenhum; falhas SQLite viram ConversationStorageError com mensagem pública genérica.
  - Rastreabilidade: RF-2, RF-5, RF-6, RF-9, RF-10; CA-3 a CA-6, CA-8.

## Serviço e contexto

- [ ] **T004 — Orquestrar turnos com histórico e fake.**
  - Dependências: T001, T003.
  - Entregáveis propostos: src/service/conversation-chat.ts e src/service/conversation-chat.test.ts.
  - Implementar ConversationChat: validar → criar/confirmar conversa → ler janela 12 → compor instructions vazio e histórico + user atual → aguardar respondedor → validar resposta → append do par → devolver conversationId/historyMessages.
  - Calcular historyMessages antes de chamar o respondedor; usar cópias de role/content e não incluir instruções, user atual ou resposta nova nessa contagem.
  - Injetar Store e respondedor, sem assumir fechamento. Não manter transação SQLite aberta durante geração.
  - Testes usando Store SQLite :memory: e fake que captura cópias do contexto: 0 e 2 nos primeiros turnos; 12 com 16 anteriores; atual exatamente uma vez; ordem/papéis; conversa vazia; IDs distintos quando omitidos; duas conversas isoladas.
  - Testar fake síncrono, Promise resolvida e falhas síncrona/assíncrona; resposta inválida não grava mensagens e resulta em erro interno, não erro de validação do cliente. Entrada inválida e UUID inexistente não chamam respondedor nem gravam.
  - Conclusão: todos os caminhos de sucesso acrescentam exatamente um par; falhas mantêm histórico anterior e podem deixar somente a nova conversa vazia.
  - Rastreabilidade: RF-3 a RF-10, RF-12; CA-1 a CA-4, CA-6, CA-8, CA-9.

- [ ] **T005 — Adaptar o modo local sem reexecutar histórico.**
  - Dependências: T001, T004.
  - Entregáveis propostos: src/service/local-chat-responder.ts e src/service/local-chat-responder.test.ts; ajuste da ajuda em [chat local existente](../../src/service/ops-chat.ts).
  - Receber ChatContext e encaminhar exclusivamente a última mensagem user a OpsChat.respond({ message }); preservar answer, action, data e mode.
  - Atualizar ajuda para distinguir histórico persistido de interpretação local por comandos explícitos. Preservar guardrails de negação, condição, ambiguidade e validação operacional.
  - Teste com ferramentas locais isoladas: uma ordem histórica de abertura seguida de consulta atual não abre outro incidente; comandos atuais válidos continuam funcionando.
  - Conclusão: histórico é entregue ao adaptador, mas somente a mensagem atual executa operação; testes diretos existentes de OpsChat preservados.
  - Rastreabilidade: RF-7, RF-11, RF-12; CA-9.

## Composição e HTTP

- [ ] **T006 — Compor o chat e integrar a borda HTTP assíncrona.**
  - Dependências: T003, T004, T005.
  - Entregáveis propostos: src/chat-application.ts; alterações em [entrada HTTP](../../src/index.ts), [servidor](../../src/http/server.ts), [rota de chat](../../src/http/chat-routes.ts) e [erros HTTP](../../src/http/errors.ts).
  - Compor createChatApplication com Store e respondedor opcionais; expor chat/close. Resolver caminho uma vez: opsPath → OPSPILOT_DB → ./data/opspilot.db, passando o mesmo valor às composições operacional e de conversa.
  - Em :memory: manter instâncias de conversa estáveis durante todos os turnos, mesmo sendo conexão separada da operacional. Não abrir banco quando Store de conversa for injetada.
  - Trocar dependência HTTP da classe concreta por ChatHandler e aguardar respond. Traduzir novos erros para 404 CONVERSATION_NOT_FOUND e 500 CONVERSATION_STORAGE_ERROR; falha de respondedor permanece 500 INTERNAL_ERROR.
  - Proteger inicialização e encerramento: fechar recursos próprios na falha de startup e evento close, tentando ambos mesmo se um close falhar; não fechar Store/conexão injetada. Criar servidor dentro do bloco de proteção.
  - Acrescentar testes de composição propostos em src/chat-application.test.ts e ciclo de vida na integração existente: recursos próprios, externos, close repetido e falha de startup. Não alterar comportamento de createOpsApplication para MCP/CLI.
  - Conclusão: nenhuma resposta é enviada antes de responder e persistir; erros não vazam detalhes internos; caminho e propriedade dos recursos são explícitos.
  - Rastreabilidade: RF-2, RF-3, RF-4, RF-7, RF-10; CA-1, CA-2, CA-6, CA-8.

- [ ] **T007 — Cobrir o contrato HTTP com :memory: e fake.**
  - Dependências: T006.
  - Entregáveis: ampliar [testes HTTP existentes](../../src/http/chat-routes.test.ts), mantendo cenários anteriores.
  - Injetar Store SQLite de conversa e fake, usar opsPath :memory: e porta dinâmica por loopback. Garantir teardown do servidor e recursos externos.
  - Provar campos anteriores mais conversationId/historyMessages, ID estável, histórico 0/2/12, mensagem atual única e isolamento entre conversas.
  - Testar UUID vazio/malformado/null, propriedade extra, message inválida e UUID inexistente; observar 400/404 e fake não chamado. Preservar 405/Allow, 413, 415, rejeição de query e contratos de tarefas.
  - Fake que resolve Promise comprova await; fake que rejeita ou retorna resposta inválida produz 500 sem mensagens do turno. Falha real de append por trigger produz 500 e rollback.
  - Manter erro operacional existente, inclusive INCIDENT_NOT_FOUND, e testar que adicionar histórico não repete abertura de incidente.
  - Conclusão: contratos HTTP rastreáveis aos critérios passam sem rede pública, credenciais ou banco pessoal.
  - Rastreabilidade: RF-3 a RF-12; CA-1 a CA-4, CA-6, CA-8, CA-9.

## Integração e entrega

- [ ] **T008 — Provar reabertura e coexistência com operações.**
  - Dependências: T003, T006.
  - Entregável proposto: src/integration/conversation-persistence.test.ts.
  - Em diretório temporário isolado, inicializar banco operacional e de conversa no mesmo arquivo, persistir operação e turno, fechar e reabrir as Stores.
  - Conferir mesmo ID, conteúdo e ordem da conversa; dados operacionais preservados; repetir inicialização idempotente sem duplicar/apagar mensagens ou seeds. Retomar conversa na composição HTTP reaberta e conferir métrica anterior.
  - Registrar que :memory: não atende reabertura após close; todos os demais testes de persistência continuam isolados em :memory:.
  - Fechar conexões e servidor antes de remover o diretório, inclusive após falha de assert, respeitando Windows.
  - Conclusão: persistência real entre instâncias e coexistência comprovadas sem tocar ./data/opspilot.db.
  - Rastreabilidade: RF-2, RF-7, RF-9, RF-12; CA-7.

- [ ] **T009 — Executar regressão e registrar evidências finais.**
  - Dependências: T001 a T008.
  - Executar npm run typecheck e npm test na raiz de [package.json](../../package.json). Executar validações direcionadas adicionais somente se houver falha ou mudança que as justifique.
  - Atualizar [guia](./quickstart.md), [plano](./plan.md), [spec](./spec.md) e [checklist](./checklists/requirements.md) conforme o comportamento entregue; documentar campos novos e limitação semântica do modo local no [README](../../README.md).
  - Registrar resultados reais, contagem de testes, limitações e eventuais divergências; não converter falha de execução do terminal em aprovação. Se continuar indisponível, manter verificações pendentes explicitamente.
  - Conferir que exemplos usam ID retornado, que paths/documentos são relativos e que não há dependências novas, dados pessoais, .env ou mudanças alheias.
  - Conclusão: testes e typecheck passam com evidência; nenhuma revisão humana é marcada pelo agente.
  - Rastreabilidade: RF-11, RF-12; CA-10.

## Dependências e pontos de verificação

T001 → T002 → T003 → T004 → T005 → T006 → T007; T008 requer T003/T006; T009 encerra a execução após ambas as integrações. Não há delegação ou agentes paralelos solicitados neste roteiro.

| Critério | Tarefas que produzem evidência |
| --- | --- |
| CA-1 | T001, T004, T006, T007 |
| CA-2 | T004, T006, T007 |
| CA-3 | T003, T004, T007 |
| CA-4 | T002, T003, T004, T007 |
| CA-5 | T002, T003 |
| CA-6 | T001, T002, T003, T004, T006, T007 |
| CA-7 | T002, T008 |
| CA-8 | T001, T003, T004, T006, T007 |
| CA-9 | T004, T005, T007 |
| CA-10 | T009 |

## Histórico e revisões

- 2026-10-26: especificação preparada após /speckit.specify.
- 2026-10-26: plano e documentos complementares preparados após /speckit.plan.
- 2026-10-26: nove tarefas técnicas definidas após /speckit.task; pedido tratado como definição de tarefas da feature 007.
- [ ] Revisão humana da especificação.
- [ ] Revisão humana do plano.
- [ ] Revisão humana das tarefas.
- [x] Implementação solicitada e executada após /speckit.implement.
- [ ] Revisão humana final.

Na fase original de tarefas não houve execução. Na implementação, o sandbox continuou indisponível, mas os comandos com execução escalada autorizada funcionaram.


## Evidências da implementação — 2026-10-26

- T001: [domínio e schemas](../../src/domain/conversation.ts), [contratos tipados](../../src/service/chat-contracts.ts) e [testes de entrada](../../src/domain/conversation.test.ts).
- T002/T003: [DDL](../../src/store/conversation-schema.ts), [Store](../../src/store/sqlite-conversation-store.ts) e [testes SQLite](../../src/store/sqlite-conversation-store.test.ts). Cobrem ordem, limites, isolamento, constraints, rollback no segundo INSERT, conexão externa e inicialização com falha.
- T004: [runChat](../../src/service/conversation-chat.ts) e [testes com fake](../../src/service/conversation-chat.test.ts). Métricas 0/2/12, retenção, falhas e resposta inválida comprovadas.
- T005: [adaptador local](../../src/service/local-chat-responder.ts), [ajuda local](../../src/service/ops-chat.ts) e [teste HTTP de não repetição](../../src/http/conversation-routes.test.ts). O teste do adaptador foi integrado ao HTTP em vez de um arquivo separado.
- T006: [composição](../../src/chat-application.ts), [ciclo de vida](../../src/chat-application.test.ts), [entrada](../../src/index.ts) e bordas HTTP atualizadas.
- T007: [contrato HTTP e fake](../../src/http/conversation-routes.test.ts); [testes HTTP anteriores](../../src/http/chat-routes.test.ts) continuam passando.
- T008: [reabertura e coexistência](../../src/integration/conversation-persistence.test.ts), usando arquivo temporário isolado e retomada HTTP.
- T009: npm test → 130 testes, 130 aprovados, zero falhas/skips; npm run typecheck → exit 0. Runtime observado: Node 24.16.0, único node encontrado no PATH. Node 22 permanece uma limitação de validação, não um teste aprovado.
- git diff --check passou. Alteração prévia em specs/002-persistencia-json-cli/example.ts preservada; nenhum commit criado.

### Ajustes ao roteiro

A referência do usuário em /speckit.implement substituiu ChatResponder.respond(context) por ChatStrategy.run({ message, history }) e colocou a contagem em metrics.historyMessages. composeMessages é a composição pura do prompt para estratégias; o modo local segue determinístico. O append de par atômico foi preservado conforme RF-10. Documentos de planejamento anteriores registram o desenho original para manter o histórico de decisões.

Nenhuma revisão humana foi marcada como realizada. Não foram usados banco pessoal, .env, credenciais ou rede pública pelos novos testes.
