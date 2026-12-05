# Tarefas — Sumarização incremental do histórico

Data: 2026-10-30.
Status: implementação e validação técnica concluídas após /speckit.implement. Revisões humanas pendentes.

Referências: [spec](./spec.md), [plano](./plan.md), [pesquisa](./research.md), [dados](./data-model.md), [contratos](./contracts/README.md), [guia](./quickstart.md), [checklist](./checklists/requirements.md), [constituição](../constitution.md).

## Regras de execução

Itens técnicos concluídos estão marcados; revisões humanas continuam pendentes. Não marcar revisão humana por execução técnica. Preservar mudanças anteriores e nunca ler .env. Usar Node 22, TypeScript ESM strict, Zod, node:http, SQLite e node:test. Consultar Context7 ao implementar APIs externas.

Contar mensagens persistidas por conversa, não turnos nem diferenças entre seq globais. Janela recente = 8; gatilho = pelo menos 8 novas elegíveis. Nenhuma tarefa autoriza apagar messages, trocar modelo ou adicionar dependência obrigatória.

As dependências abaixo são ordem de trabalho, não solicitação de delegação a agentes.

## 1. Preparação e domínio

- [ ] T001 Registrar revisão humana da especificação/plano quando efetivamente fornecida, inclusive lacuna transitória de até 7 mensagens e limites heurísticos; não inferir aprovação deste checklist.
- [x] T002 Conferir Git/Node 22 e registrar baseline de testes/typecheck antes de alterar código. Identificar fakes de ConversationStore e consumidores de trace/contextBreakdown afetados, preservando trabalho anterior.
- [x] T003 Criar [src/domain/conversation-summary.ts](../../src/domain/conversation-summary.ts): schemas/tipos de resumo, snapshot, resultado, métricas, erros e evento summarize. Definir janela 8, lote mínimo 8, meta/teto 150 tokens estimados (600 unidades UTF-16), inteiros seguros, UUID e timestamp UTC.
- [x] T004 Testar domínio: vazio/NUL/excesso, segredo sintético, seq/revisão inválidos, evento sem conteúdo privado e contagem por linhas com seq intercaladas. Distinguir atual, turno e mensagem. (CA-1, CA-2, CA-3)

Dependências: T003 após T002; T004 após T003. T001 permanece controle humano explícito, sem aprovação automática.

## 2. Transporte e sumarizador

- [x] T005 Estender [ModelClient](../../src/llm/model-client.ts) e [OpenRouterClient](../../src/llm/openrouter-client.ts) com completeStructuredDetailed opcional, usage validado e maxOutputTokens. Preservar retorno cru de completeStructured e compatibilidade do refletor/consolidador; reutilizar transporte sem aplicar limite global indevido.
- [x] T006 Testar transporte com fetch fake: JSON schema estrito, max_tokens 512 para resumo, require_parameters, stop/sem tools, JSON/length/upstream inválidos, abort e usage ausente/inválido como null. Confirmar contrato antigo inalterado, sem credenciais/rede. (CA-3, CA-8, CA-9)
- [x] T007 Implementar [HistorySummarizer](../../src/service/history-summarizer.ts): interface injetável, prompt fixo, somente resumo anterior + elegíveis ordenadas, saída {summary:string} estrita. Preservar decisões/fatos/pendências sem autorizar operações; redigir mensagens reconhecidas como segredo antes de envio e validar saída sem truncamento.
- [x] T008 Implementar blocos limitados: payload completo <=6000 tokens estimados por chamada, reserva para resumo intermediário, partes Unicode identificadas por seq/role/índice e no máximo 4 chamadas. Preflight rejeita entrada que não caiba antes de chamar provedor; intermediários ficam em memória e nenhum cursor avança parcialmente.
- [x] T009 Testar sumarizador com modelo fake: ordem/papéis/mesclagem, anterior ausente, instrução maliciosa, redação de segredo, resposta inválida, caracteres Unicode, 1–4 blocos e excesso de capacidade. Conferir contagens/usage incluindo tentativas falhas e cliente sem método detalhado. Não alegar qualidade real de condensação. (CA-3, CA-8)

Dependências: T005 após T003; T006 após T005; T007 após T003/T005; T008 após T007; T009 valida T007/T008.

## 3. Snapshot e persistência

- [x] T010 Acrescentar DDL aditivo em [conversation-schema](../../src/store/conversation-schema.ts) e contratos em [ConversationStore](../../src/store/conversation-store.ts): conversation_summaries com PK/FK/CHECKs, leitura corrente, namespace do banco, snapshot consistente e commit condicional. Atualizar mocks existentes; não abrir conexão separada para :memory:.
- [x] T011 Implementar snapshot na [SqliteConversationStore](../../src/store/sqlite-conversation-store.ts): resumo + últimas 8 + elegíveis em transação curta sem await; seq real, contagem por conversa, leitura limitada e complete false quando não contiver lote integral. Gerar fingerprint verificável do intervalo.
- [x] T012 Implementar commitSummary em BEGIN IMMEDIATE: validar revisão/cursor esperados, associação da cobertura à conversa, snapshot completo e intervalo relido; sinal/Store aberta/consumidor ativo antes de escrever. Atualizar texto/cursor/revisão/instante atomicamente, rollback em erro, retornar conflito sem retry de modelo.
- [x] T013 Testar SQLite :memory:: snapshots 8/14/16/22/24, seq intercaladas, cobertura monotônica, dados corrompidos, snapshot incompleto, cancelamento e rollback. Testar inserção/alteração durante await e cursor arbitrário sem cobrir linhas não enviadas. (CA-1 a CA-5, CA-9)
- [x] T014 Testar arquivo temporário/reabertura e duas conexões: DDL idempotente coexistindo com messages/memories/operações, cache persistido, PK/FK, conflito de revisão e resultado antigo rejeitado. Verificar propriedade de conexão/fechamento e limpar apenas arquivos próprios do teste. (CA-4, CA-5)

Dependências: T010 após T003; T011/T012 após T010; T013/T014 após T011/T012. Store não mantém lock durante chamada ao sumarizador.

## 4. Coordenação e ciclo de vida

- [x] T015 Implementar [SummaryCoordinator](../../src/service/summary-coordinator.ts): gatilho >=8 elegíveis, cache literal para 0–7, snapshot completo, uma atualização por preparação e releitura coerente após espera. Sumário confirmado sobrevive a falha da resposta posterior.
- [x] T016 Implementar registro compartilhado por namespace do banco + conversationId: arquivo absoluto normalizado, :memory: isolado e identidade do DatabaseSync injetado. Coalescer mesmo lote no processo sem misturar bancos/conversas; CAS continua obrigatório entre conexões/processos.
- [x] T017 Implementar sinais individuais e trabalho compartilhado de até 30 s: cancelar um consumidor preserva outros, todos cancelados impedem commit, resultados tardios são consumidos sem efeitos. close interrompe/cancela/drena recursos próprios antes de Store e não espera indefinidamente modelo que ignore sinal.
- [x] T018 Implementar fallback e cooldown de 60 s com relógio fake/injetável, capacidade limitada conforme plano (até 256 chaves inativas), expiração/LRU e fallback por saturação sem remover trabalho ativo. Não ter timer de retry; corrupção/leitura sem estado confiável continua erro de Store.
- [x] T019 Testar coordenador com promessas e relógio controlados: chamadas únicas, cache sem writes, namespace, consumidor único/todos cancelados, 30 s/60 s, saturação, shutdown e resultados/rejeições tardias. Conferir ausência de novas chamadas em cooldown e de avanço de cursor após falha/conflito. (CA-1, CA-2, CA-5, CA-9)

Dependências: T015 após Store e sumarizador; T016–T018 refinam T015; T019 valida T015–T018. Não usar sleeps.

## 5. Chat, contexto, evento e configuração

- [x] T020 Integrar coordenador em [ConversationChat](../../src/service/conversation-chat.ts) e definir HISTORY_LIMIT=8 global. Preservar ordem validar/existência → recall original → criar quando necessário → preparar resumo/janela → estratégia → append → aprendizado atual. Tempo de manutenção participa do orçamento de 180 s; não gerar/apendar após abort.
- [x] T021 Acrescentar conversationSummary separado em [chat-contracts](../../src/service/chat-contracts.ts), compor sistema → resumo user rotulado → histórico → memórias → atual. Atualizar orientação do sistema; não mudar entrada de authorizeMutation nem do refletor.
- [x] T022 Estender [ContextMeter](../../src/context/tokens.ts), schemas de resultado/trace e fakes: fonte summary em total estimado, historyMessages <=8, métricas summaryCalls/summaryPromptTokens/summaryStatus separadas da estratégia. Usage desconhecido permanece null; seguidores não recebem cobrança duplicada.
- [x] T023 Integrar evento summarize pós-commit: callback sanitizado uma vez pelo proprietário e trace da resposta correspondente; cache/falha/conflito não geram sucesso. Callback funciona mesmo se geração posterior falhar; falha de observador não repete commit. Não adicionar ferramenta/outbox.
- [x] T024 Atualizar [composição](../../src/chat-application.ts), [configuração](../../src/llm/config.ts), HTTP e [CLI](../../src/chat-cli.ts): opções/injeção, SUMMARIZATION_ENABLED 0|1, precedência, default por modo, reutilização de cache desativado, ownership e startup/close. HTTP emite evento sanitizado a stderr; CLI apresenta o mesmo evento sem duplicá-lo e exibe métricas em [chat-metrics](../../src/chat-metrics.ts).
- [x] T025 Testar serviço/HTTP/CLI e regressão: ordem exata do prompt com resumo, atual única, 8 recentes, métricas/total, evento único após commit e observabilidade se estratégia falhar. Incluir resumo com ordem de incidente/forget sem autorização nem aprendizado; preservar conteúdo original persistido e falhas de recall. (CA-6, CA-7, CA-8)
- [x] T026 Testar modos/configuração/fechamento: local sem rede, enabled/disabled, cache existente sem chamada, variável inválida, injeção sem credenciais, cancelamento compartilhado e falha de startup sem vazamento/fechamento de Store alheia. (CA-9, CA-10)

Dependências: T020 após T015–T019; T021 após T003; T022 após T005/T021; T023 após T012/T015; T024 após T020–T023; T025/T026 após integração.

## 6. Documentação e verificação final

- [x] T027 Atualizar [README](../../README.md), [guia](./quickstart.md), [contratos](./contracts/README.md) e exemplos afetados: janela 8, primeira oportunidade normal na nona requisição, lote/cursor, meta estimada, lacuna de até 7 mensagens, memória versus resumo, limites de entrada/fallback/cooldown e evento não durável. Preservar histórico de decisões e corrigir exemplos executáveis quando aplicável.
- [x] T028 Executar testes direcionados e suíte completa/typecheck em Node 22 sem rede/credenciais, incluindo regressão das features 007–011. Validar exemplos executáveis alterados e formatação dos arquivos da feature. Não repetir testes já aprovados sem mudança/falha que justifique.
- [x] T029 Registrar evidências reais em validation.md: comandos, versão Node, contagens, falhas resolvidas e limitações. Atualizar checklist/tarefas apenas com execução comprovada; separar qualidade de modelo real (não executada sem autorização) dos testes com fake.
- [x] T030 Conferir resultado concreto contra os 10 critérios de aceite e apresentar arquivos/evidências para revisão humana final. Manter revisões humanas pendentes até manifestação explícita; não marcar aprovação por testes verdes.

Dependências: T027 após comportamento definido/implementado; T028 após mudanças de código; T029 após validação; T030 após T027–T029.

## Rastreabilidade dos critérios de aceite

| Critério | Tarefas principais |
| --- | --- |
| CA-1 | T003, T004, T011, T013, T015, T019, T020 |
| CA-2 | T004, T011, T013, T015, T019 |
| CA-3 | T004–T009 |
| CA-4 | T010–T014 |
| CA-5 | T011–T014, T016, T019 |
| CA-6 | T020–T022, T025 |
| CA-7 | T021, T025 |
| CA-8 | T005, T006, T009, T022, T023, T025 |
| CA-9 | T006, T012, T013, T017–T020, T026 |
| CA-10 | T024, T026–T030 |

## Estado desta fase

29 tarefas técnicas executadas; T001 e revisões humanas permanecem pendentes. Código, DDL aditivo e testes implementados sem nova dependência. Ver [evidências](./validation.md): baseline 205, suíte completa 235 testes passou, typecheck e exemplos validados.
