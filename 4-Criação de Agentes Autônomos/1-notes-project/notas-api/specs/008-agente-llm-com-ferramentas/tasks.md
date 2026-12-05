# Tarefas — Agente com LLM e ferramentas

Data: 2026-10-26.
Status: T001–T012 concluídas após solicitação explícita /speckit.implement em 2026-10-26. Revisões humanas e smoke real permanecem pendentes. O roteiro abaixo é preservado como histórico e critérios da entrega.

Referências: [spec](./spec.md), [plano](./plan.md), [pesquisa](./research.md), [modelo](./data-model.md), [contratos](./contracts/README.md), [guia](./quickstart.md), [exemplo offline](./example.ts), [checklist](./checklists/requirements.md), [constituição](../constitution.md).

## Regras e escopo

Executar por dependências; cada tarefa deve caber em um commit com seus testes pertinentes. Criar commits não faz parte deste pedido. Novos caminhos listados são propostas relativas à raiz, não arquivos entregues.

Usar Node 22, TypeScript ESM strict, Zod existente, fetch nativo e node:http. Não adicionar SDK, carregar .env, usar credencial real ou consultar rede pública na suíte. Preservar features anteriores e alterações preexistentes, inclusive o exemplo da feature 002. Não marcar revisões humanas automaticamente.

## Contratos e configuração

- [ ] **T001 — Definir domínio e contratos internos do agente.**
  - Dependências: nenhuma tarefa técnica; observar revisões de fase.
  - Entregáveis propostos: src/domain/llm.ts e testes; src/llm/model-client.ts; ampliar [chat-contracts.ts](../../src/service/chat-contracts.ts).
  - Definir ModelRequest, ModelReply, mensagens system/user/assistant/tool e chamadas function; RunOptions com signal opcional e limites internos positivos.
  - Ampliar StrategyResult para local/llm, mantendo compatibilidade local e trace obrigatório somente no llm. Definir eventos action/observation/answer sem pensamentos privados ou argumentos brutos.
  - Criar erros de configuração, provedor, timeout e limite com códigos de [contratos](./contracts/README.md), sem expor cause.
  - Testes: validação discriminada, métricas inteiras não negativas e latência não negativa, campos obrigatórios llm, resultado local válido, formatos de eventos e limites inválidos.
  - Conclusão: contratos compilam com os consumidores atuais; formatos externos têm schemas sem I/O no domínio.
  - Rastreabilidade: RF-1, RF-13 a RF-17; CA-8, CA-9, CA-10.

- [ ] **T002 — Resolver configuração sem acessar segredos desnecessariamente.**
  - Dependências: T001.
  - Entregáveis propostos: src/llm/config.ts e src/llm/config.test.ts.
  - Resolver CHAT_MODE ausente/local/llm; rejeitar outros valores. local não consulta chave/modelo; llm exige OPENROUTER_API_KEY e OPENROUTER_MODEL não vazios.
  - Permitir teste por objeto de ambiente fake. Nunca serializar process.env, credencial ou valor inválido em mensagens.
  - Testes com getters/spies: local não lê chave; llm valida campos; erros mencionam nomes de variáveis, sem valores. A precedência da estratégia injetada será comprovada em T009.
  - Conclusão: configuração validada antes de criar recursos dependentes, sem .env ou modelo comercial padrão.
  - Rastreabilidade: RF-2 a RF-4; CA-7.

## Transporte, ferramentas e autorização

- [ ] **T003 — Implementar cliente REST OpenRouter com fetch fake.**
  - Dependências: T001.
  - Entregáveis propostos: src/llm/openrouter-client.ts e src/llm/openrouter-client.test.ts.
  - Usar endpoint HTTPS fixo de chat completions, redirect error, Authorization privado, stream false, tool_choice auto, tools em cada rodada e provider.require_parameters true. Sem retry automático ou nova dependência.
  - Normalizar escolha única: stop com texto final ou tool_calls com lista válida. Rejeitar truncamento/filtro, JSON/estrutura inválida, IDs vazios/duplicados na resposta e mais de 20 propostas por resposta. Nome desconhecido e arguments string com JSON inválido ficam para o executor, sem execução no cliente.
  - Propagar signal até fetch e leitura do corpo; descartar campos de reasoning. Manter mensagem assistant/tool_calls necessária à correlação.
  - Testes: endpoint/headers/body, segunda rodada com tools, texto e ferramentas, 401/402/429/5xx, transporte, corpo inválido, finish_reason incoerente, sinal abortado e erro durante leitura. A chave fake não deve aparecer nos erros.
  - Conclusão: protocolo validado e erros upstream sanitizados; nenhuma requisição real.
  - Rastreabilidade: RF-2, RF-5, RF-8, RF-9, RF-16, RF-17, RF-20; CA-3, CA-5, CA-9, CA-10.

- [ ] **T004 — Adaptar as sete ferramentas existentes para o agente.**
  - Dependências: T001.
  - Entregáveis propostos: src/agents/llm-tool-registry.ts e testes.
  - Reutilizar [registro existente](../../src/agents/tools.ts): nomes, descrições, schemas e execute. Converter com io input/draft-07 conforme [exemplo validado](./example.ts), sem copiar regras de negócio.
  - Expor somente as sete ferramentas da spec. Resolver nome por allowlist própria, parsear argumentos JSON e validar schema antes da execução.
  - Distinguir rejeição pré-execução de execução efetiva e de resultado; erros de domínio permitidos viram observações controladas; erros internos não viram texto bruto para o modelo.
  - Testes: sete nomes exatos, defaults, enums, JSON inválido, propriedades extras, nomes desconhecidos/propriedades herdadas e falha de conversão de schema não representável; spy confirma ausência de execução nas rejeições.
  - Conclusão: definições serializáveis e validação reaproveitada, sem ferramenta arbitrária de shell/SQL/rede.
  - Rastreabilidade: RF-7, RF-9, RF-10, RF-12; CA-3, CA-5.

- [ ] **T005 — Implementar política pura de mutação vinculada ao turno atual.**
  - Dependências: T001, T004.
  - Entregáveis propostos: src/agents/mutation-policy.ts e testes; extração de regras locais se necessária, preservando os testes de [OpsChat](../../src/service/ops-chat.ts).
  - Derivar autorização none/open/resolve somente da mensagem atual original e cadastro conhecido, sem usar texto do modelo, histórico ou runbook.
  - Abertura exige intenção explícita, serviço único conhecido e sev1/sev2/sev3; comparar chamada com serviço/severidade autorizados. Resolução exige intenção e UUID explícitos; preservar resumo explicitamente informado.
  - Bloquear negação, condição, pergunta, texto apenas citado, múltiplas intenções mutantes, serviços/severidades ambíguos e conversões implícitas low/auth.
  - Limitar a uma execução mutante por turno, consumindo autorização na tentativa efetiva mesmo se a ferramenta retornar erro; rejeição de schema não consome. Integrar consumo ao loop em T008.
  - Testes tabelados: abertura/resolução válidas, divergência de argumentos, nome sem pedido operacional, conteúdo histórico malicioso, citação, runbook, negação/condição, múltiplos serviços e segunda tentativa.
  - Conclusão: chamadas propostas pelo modelo não ampliam autorização; limitações de linguagem documentadas, sem prometer interpretação universal.
  - Rastreabilidade: RF-10, RF-11, RF-18; CA-4, CA-5, CA-6, CA-10.

## Cancelamento e execução

- [ ] **T006 — Criar orçamento de execução cancelável.**
  - Dependências: T001.
  - Entregáveis propostos: src/service/chat-execution.ts e testes.
  - Controlar deadline 180 s, 10 chamadas de modelo e 20 execuções de ferramentas; validar limites menores injetados para testes. Usar relógio monotônico/agendador substituíveis.
  - Implementar espera cancelável que encerra a promessa pública e impede continuação do loop. Limpar timers/listeners em finally, tratar rejeição tardia e checar prazo/sinal após await e antes de efeitos.
  - Testes: abort prévio, deadline durante espera, fake que ignora sinal e resolve/rejeita depois, nenhum callback de efeito após abort, teto exato e limpeza em sucesso/erro.
  - Conclusão: cancelamento não é apenas Promise.race envolvendo um loop que continua; não há rejeições soltas ou timers pendentes.
  - Rastreabilidade: RF-16, RF-18, RF-20; CA-9, CA-10.

- [ ] **T007 — Propagar cancelamento à ferramenta externa de status.**
  - Dependências: T004, T006.
  - Entregáveis: adaptar [ProviderStatusService](../../src/service/provider-status-service.ts), callback correspondente em [tools](../../src/agents/tools.ts) e testes existentes.
  - Acrescentar signal opcional como metadado interno, sem alterar o schema apresentado ao modelo. Combiná-lo com timeout por tentativa; abort de turno encerra fetch/leitura/retries.
  - Preservar comportamento anterior quando não houver sinal, incluindo observações de erro e política de tentativas. Encerrar o turno por sinal no executor mesmo que a ferramenta retorne uma observação ao abortar.
  - Testes com fetch fake: sinal propagado, abort durante fetch e body, nenhum retry após abort, fluxo antigo sem sinal preservado.
  - Conclusão: rede externa não mantém novas tentativas após timeout do turno; MCP/CLI continuam compatíveis.
  - Rastreabilidade: RF-7, RF-16, RF-19, RF-20; CA-9, CA-11.

- [ ] **T008 — Implementar estratégia LLM com loop, trace e métricas.**
  - Dependências: T003, T004, T005, T006, T007.
  - Entregáveis propostos: src/service/llm-chat-strategy.ts e testes; src/agents/system-prompt.ts e testes.
  - Compor sistema + histórico fornecido pela feature 007 + atual exatamente uma vez. Não criar segunda memória. Manter contexto transitório com assistant/tool_calls e observações correlacionadas.
  - Validar IDs únicos no turno antes de executar o lote recebido; processar sequencialmente, checando orçamento e autorização antes de cada execução. Recusar segunda tentativa mutante mesmo com outro ID.
  - Rejeições de nome/schema/política viram observações sem toolCalls; execuções incrementam toolCalls mesmo em erro de domínio. llmCalls conta tentativas iniciadas. Registrar trace público sanitizado e latencyMs.
  - Retornar final válida com mode llm e última action/data bem-sucedida, ou null/null. Não considerar conteúdo intermediário como resposta final nem retry de turno inteiro. Erro interno encerra o loop.
  - Testes de fake roteirizado: resposta sem tools, consulta → observação → final, várias consultas, erros corrigidos, último sucesso seguido de rejeição, IDs repetidos em rodadas distintas, limites, mutação única e conclusão tardia após abort.
  - Conclusão: execução é determinística sob fake e consulta Store real em :memory:; resposta factual é instruída pelo prompt, sem expor cadeia privada de raciocínio.
  - Rastreabilidade: RF-1, RF-5 a RF-18, RF-20; CA-1 a CA-6, CA-8 a CA-10.

## Composição, HTTP e persistência

- [ ] **T009 — Integrar estratégia, configuração e validação de resultado.**
  - Dependências: T002, T008.
  - Entregáveis: adaptar [composição do chat](../../src/chat-application.ts), [ConversationChat](../../src/service/conversation-chat.ts), [entrada](../../src/index.ts) e testes.
  - Precedência: estratégia explícita → seleção CHAT_MODE. Testar que injeção dispensa qualquer leitura de configuração, inclusive se ambiente automático for inválido. local não instancia cliente.
  - Validar configuração antes de recursos próprios quando possível; preservar fechamento em startup malsucedido e propriedade de Stores injetadas.
  - Ampliar schema de resultado para local/llm preservando trace/métricas; repassar RunOptions, checar abort antes de append e manter historyMessages sob controle de ConversationChat.
  - Persistir somente par user/answer final; não gravar trace, system ou tool messages. Em falha, não gravar turno parcial nem desfazer ferramenta já confirmada.
  - Testes: modos e injeção, local anterior, trace não removido, resultado inválido, abort antes de append, falha de geração depois de uma mutação sem replay.
  - Conclusão: modo llm pode ser escolhido pela configuração e local permanece funcional sem chave/modelo.
  - Rastreabilidade: RF-1 a RF-6, RF-13 a RF-15, RF-18, RF-19; CA-1, CA-2, CA-7, CA-8, CA-10, CA-11.

- [ ] **T010 — Integrar erros e cancelamento à borda HTTP.**
  - Dependências: T006, T009.
  - Entregáveis: adaptar [rota](../../src/http/chat-routes.ts), [servidor](../../src/http/server.ts), [erros HTTP](../../src/http/errors.ts), ciclo de vida e testes.
  - Traduzir 502 LLM_PROVIDER_ERROR, 504 CHAT_TIMEOUT e 422 CHAT_EXECUTION_LIMIT, preservando envelope e erros anteriores.
  - Criar sinal por requisição e cancelar quando res fechar sem conclusão; limpar listeners ao terminar. No shutdown, abortar turnos ativos antes de fechar Stores.
  - Não escrever resposta em socket fechado. Não alterar corpo aceito, limites, métodos, query ou Content-Type atuais.
  - Testes: erro sanitizado sem chave/corpo upstream, timeout com socket ativo, cliente desconectado durante modelo e shutdown durante turno; verificar ausência de ferramentas/append tardios e recursos liberados.
  - Conclusão: falhas não viram sucesso nem deixam agente escrevendo após cancelamento.
  - Rastreabilidade: RF-13, RF-16 a RF-20; CA-7, CA-9, CA-10, CA-11.

- [ ] **T011 — Comprovar integração HTTP com memória e ferramentas reais isoladas.**
  - Dependências: T009, T010.
  - Entregáveis propostos: src/http/llm-chat-routes.test.ts e/ou src/integration/llm-chat.test.ts, sem duplicar cenários unitários sem necessidade.
  - Usar ModelClient/fetch fake, Stores :memory:, porta dinâmica loopback e teardown completo. Não usar credencial, rede pública ou banco pessoal.
  - Provar “me chame de Caio” → “qual é meu nome?” com mesmo ID e métrica 2; janela 12 dentre 16 anteriores com retenção; conversa distinta não recebe nome.
  - Provar list_alerts com correlação correta; open_incident checkout/sev2 explícito cria exatamente um registro; consulta seguinte não repete ordem histórica. Provar bloqueio de mutação proposta pelo fake sem autorização atual.
  - Conferir mode/trace/action/data/métricas; entrada estrita sem userId/strategy/reflect; falha final após efeito operacional mantém incidente, não grava par e não repete execução.
  - Conclusão: critérios completos de contrato comprovados por fake sem alegar qualidade de modelo real.
  - Rastreabilidade: RF-5 a RF-20; CA-1 a CA-11.

## Verificação e entrega

- [ ] **T012 — Executar regressão, validar exemplo e atualizar evidências.**
  - Dependências: T001 a T011.
  - Executar npm run typecheck e npm test na raiz de [package.json](../../package.json); revalidar [exemplo offline](./example.ts) após mudanças nos contratos.
  - Executar em Node 22 e registrar runtime/resultados reais. Se indisponível, declarar limitação e manter esse item de validação pendente, sem marcar a tarefa integralmente concluída.
  - Atualizar [README](../../README.md), [guia](./quickstart.md), [contratos](./contracts/README.md), [plano](./plan.md), [spec](./spec.md) e [checklist](./checklists/requirements.md), distinguindo entregue, testado e não verificado.
  - Conferir ausência de dependências novas, .env, credenciais e migrações indevidas; preservar alterações prévias. git diff --check deve passar.
  - Documentar modelo com tools escolhido pelo usuário e ambiente para smoke opcional separado. Não executar chamadas pagas automaticamente; smoke não bloqueia suíte determinística, mas deve permanecer não verificado se não executado.
  - Conclusão: regressão, typecheck e exemplo aprovados com evidências; compatibilidade Node 22 comprovada ou explicitamente pendente; revisões humanas continuam abertas.
  - Rastreabilidade: RF-19 a RF-21; CA-11, CA-12.

## Ordem de execução

T001 habilita T002/T003/T004/T006. T005 depende de T004; T007 depende de T004/T006; T008 integra T003–T007. T009 depende de T002/T008; T010 depende de T006/T009; T011 depende de T009/T010; T012 conclui após todas as anteriores.

A existência de tarefas sem dependência entre si não solicita delegação ou agentes paralelos. Não iniciar implementação com /speckit.task.

## Matriz de aceite

| Critério | Tarefas de evidência |
| --- | --- |
| CA-1 | T008, T009, T011 |
| CA-2 | T008, T009, T011 |
| CA-3 | T003, T004, T008, T011 |
| CA-4 | T005, T008, T011 |
| CA-5 | T003, T004, T005, T008 |
| CA-6 | T005, T008, T011 |
| CA-7 | T002, T009, T010 |
| CA-8 | T001, T008, T009, T011 |
| CA-9 | T003, T006, T007, T008, T010 |
| CA-10 | T003, T005, T006, T008, T009, T010, T011 |
| CA-11 | T007, T009, T010, T011, T012 |
| CA-12 | T012 |

## Histórico e pendências

- 2026-10-26: especificação preparada após /speckit.specify.
- 2026-10-26: planejamento preparado após /speckit.plan; exemplo offline executado com sucesso em Node 24.16.0.
- 2026-10-26: doze tarefas definidas após /speckit.task. Nenhum código de aplicação, teste ou exemplo foi executado/alterado nesta fase de tarefas.
- [ ] Revisão humana da especificação.
- [ ] Revisão humana do plano.
- [ ] Revisão humana das tarefas.
- [x] Implementação solicitada e executada após /speckit.implement.
- [x] Regressão em Node 22.20.0: 154/154 testes passaram.
- [ ] Smoke real opcional, se configurado e autorizado.
- [ ] Revisão humana final.

O exemplo offline validado no planejamento é evidência de schemas/composição existentes, não do cliente OpenRouter ou do loop futuro.


## Evidências finais da implementação — 2026-10-26

| Tarefa | Arquivos e evidência |
| --- | --- |
| T001 | [Domínio](../../src/domain/llm.ts), [contratos do cliente](../../src/llm/model-client.ts), [contratos do chat](../../src/service/chat-contracts.ts), [teste do resultado discriminado](../../src/domain/llm.test.ts) |
| T002 | [Configuração](../../src/llm/config.ts) e [testes sem ler chave em modo local](../../src/llm/config.test.ts) |
| T003 | [Cliente REST](../../src/llm/openrouter-client.ts) e [fixtures/fetch fake](../../src/llm/openrouter-client.test.ts) |
| T004 | [Registro adaptado](../../src/agents/llm-tool-registry.ts) e [testes de schema/nome/JSON](../../src/agents/mutation-policy.test.ts) |
| T005 | [Política pura](../../src/agents/mutation-policy.ts), [testes de autorização](../../src/agents/mutation-policy.test.ts) e [testes de uma mutação por turno](../../src/service/llm-chat-strategy.test.ts) |
| T006 | [Orçamento cancelável](../../src/service/chat-execution.ts) e [testes de limites/conclusão tardia](../../src/service/chat-execution.test.ts) |
| T007 | [Status com sinal opcional](../../src/service/provider-status-service.ts), [callback](../../src/agents/tools.ts) e [testes de cancelamento sem retry](../../src/service/provider-status-cancellation.test.ts) |
| T008 | [Estratégia](../../src/service/llm-chat-strategy.ts), [instruções](../../src/agents/system-prompt.ts) e [testes roteirizados](../../src/service/llm-chat-strategy.test.ts) |
| T009 | [Composição](../../src/chat-application.ts), [ConversationChat](../../src/service/conversation-chat.ts) e [integração com ambiente/fake](../../src/http/llm-chat-routes.test.ts) |
| T010 | [Rota](../../src/http/chat-routes.ts), [servidor e shutdown](../../src/http/server.ts), [erros](../../src/http/errors.ts) e [testes de desconexão/timeout/shutdown](../../src/http/llm-chat-routes.test.ts) |
| T011 | [HTTP com memória, abertura e consulta](../../src/http/llm-chat-routes.test.ts), cliente fake e SQLite :memory: |
| T012 | 154 testes aprovados em Node 22.20.0, typecheck e exemplo offline aprovados; documentação atualizada |

### Comandos e resultados

- node --import tsx --test --test-reporter=spec "src/**/*.test.ts", usando Node portátil 22.20.0: **154 testes, 154 aprovados, zero falhas, zero skips**. Exit 0.
- TypeScript com --noEmit sob Node 22.20.0: exit 0.
- npm run typecheck no runtime instalado Node 24.16.0: exit 0.
- Exemplo offline da feature: exit 0 nos runtimes 22.20.0 e 24.16.0.
- Regressão intermediária no Node 24.16.0: 152 testes aprovados antes dos dois últimos testes adicionados; a contagem final 154 acima corresponde ao Node 22.
- git diff --check: exit 0; apenas avisos de conversão LF/CRLF.
- Nenhuma chamada real ao OpenRouter, chave lida de .env, migração de banco ou nova dependência de aplicação. Nenhum commit criado.

### Ajustes e limites

O Node 22 portátil foi obtido da distribuição oficial em diretório temporário, com SHA-256 conferido. Não substituiu o runtime instalado. A primeira execução nele revelou três falhas de testes antigos por aviso experimental SQLite em stderr. [Helper de diagnóstico](../../src/integration/process-diagnostics.ts) e [teste específico](../../src/integration/process-diagnostics.test.ts) retiram somente esse aviso conhecido na avaliação; outros avisos/erros seguem visíveis. O teste de stack no [processo HTTP](../../src/integration/application.test.ts) foi ancorado por linha. Nenhum warning de produção foi suprimido.

O cadastro atual já contém auth; um teste novo foi corrigido para usar servico-inexistente, sem alterar seeds. A política de escrita foi implementada em módulo puro separado, preservando o interpretador local em vez de refatorá-lo. Ela aceita gramática conservadora, não português arbitrário, e restringe serviço/severidade/UUID aos argumentos autorizados.

As leituras internas de cadastro usadas para autorização não contam como toolCalls do agente; o contador registra as execuções solicitadas pelo modelo. O registro e o prompt não substituem autenticação, fora do escopo. A fidelidade de respostas do modelo real não é comprovada pelos fakes.

Smoke real permanece não executado: configurar CHAT_MODE=llm, OPENROUTER_API_KEY e OPENROUTER_MODEL para uso. Revisões humanas continuam pendentes e não foram marcadas pelo agente. Alterações preexistentes, incluindo o exemplo da feature 002 e a feature 007, foram preservadas.
