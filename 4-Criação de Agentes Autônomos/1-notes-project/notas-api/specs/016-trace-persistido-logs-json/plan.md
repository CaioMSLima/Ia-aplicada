# Plano 016 — Trace persistido e logs JSON

Data: 2026-11-02.
Status: desenho implementado sob P-1/P-2 e R-1 após pedido explícito /speckit.implement. Decisões/revisões humanas continuam registradas separadamente. Progresso e evidências nas [tarefas](./tasks.md) e [validação](./validation.md).

Referências: [spec](./spec.md), [pesquisa e decisões](./research.md), [modelo de dados](./data-model.md), [contratos](./contracts/README.md), [validação](./quickstart.md), [tarefas para revisão](./tasks.md), [checklist](./checklists/requirements.md), [constituição](../constitution.md).

## 1. Escopo e decisões propostas

Este plano interpreta /speckit.plain como pedido de planejamento da última feature, 016. O comando permite preparar o desenho; não responde Q-1/Q-2 nem aprova a especificação. Mantidas P-3 a P-5: ID gerado no servidor, observação na fronteira HTTP de /chat nos dois modos e consulta de snapshots finalizados. CLI não cria registros de requests.

| Tema | Proposta |
| --- | --- |
| Correlação | UUID v4 canônico, gerado com função injetável baseada em randomUUID, antes de método/body/query. Corpo e X-Request-id iguais, inclusive nos erros atendidos pela rota. ID recebido não é adotado. |
| Captura | Coletor por atendimento, com port explícito nas opções do chat; sequência 1..N atribuída na emissão, não no retorno do grafo. |
| SQLite | RequestStore.saveFinal grava requests + trace_events numa transação, uma vez ao selar o atendimento; consulta ordenada por seq. Sem gravação de estado em execução. |
| Q-1/P-1 | Política proposta sanitized_trace: whitelist estrutural, answer permitido com sanitização/limites. Alternativa metadata_only já delimitada nos dados, aguardando escolha humana. |
| Q-2/P-2 | Confirmar observação antes de enviar a resposta; falha de captura/gravação gera 500 sanitizado, mantendo ID e efeitos já confirmados. Resposta degradada não é ativada implicitamente. |
| Consulta | GET /requests/:id retorna {request, trace}. 400 ID/query inválidos, 404 sem snapshot, 405 com Allow: GET. Sem novo registro de requests pela consulta. |
| Logs | Logger próprio em src/obs/logger.ts, JSONL em stderr por padrão, somente metadados validados; fila limitada e sem espera do chat pelo destino. Sem pacote novo. |

Os detalhes abaixo preservam o desenho preparado para revisão; a implementação técnica agora disponibiliza as APIs/tabelas descritas. Os [contratos](./contracts/README.md) e o [modelo de dados](./data-model.md) descrevem os campos e as [evidências](./validation.md) delimitam o que foi validado.

## 2. Arquitetura e responsabilidade

Fluxo de escrita: HTTP → RequestObservationService → RequestStore. Fluxo do chat continua HTTP → ConversationChat → grafo/serviços → Stores existentes. O domínio contém schemas, projeções puras e erros; SQLite/logger ficam nos adaptadores de I/O.

- **Domínio proposto:** `src/domain/request-observation.ts` para RequestSnapshot, PersistedTraceEvent, métricas conhecidas, projeções e erros de consulta/armazenamento/captura. Reusar enums/schemas existentes sem importar Store, stream, HTTP ou banco para o domínio.
- **Serviço proposto:** `src/service/request-observation.ts` para begin/selagem/finalização e find; injeta IDs, relógios, logger e RequestStore. O handle do atendimento não expõe request/body/ServerResponse ao domínio.
- **Store proposto:** `src/store/request-store.ts`, `src/store/sqlite-request-store.ts`, `src/store/request-schema.ts` e mock em memória. Salvar e ler agregado validado, não blobs arbitrários.
- **Logger proposto:** `src/obs/logger.ts`, com port/sink injetável e validação final de metadados antes da serialização. Não é o repositório de trace e não recebe payload livre.
- **Observação do turno:** port opcional em [RunOptions](../../src/service/chat-contracts.ts), instância por atendimento, com operações conceituais recordTrace/updateContext/updateMetrics. Chamadores HTTP de produção recebem o port; chamadas diretas/CLI mantêm comportamento sem persistência HTTP.

A dependência de observabilidade deve ser explícita quando o servidor habilita /chat; ajustar os chamadores e testes do factory HTTP, sem criar SQLite em memória silenciosamente em produção. O factory sem chat continua atendendo tarefas. Novas opções de injeção pertencem à composição, sem novo campo HTTP ou variável .env.

## 3. Ciclo de vida HTTP e confirmação

1. O servidor identifica /chat e inicia um handle: ID validado, relógio UTC/monotônico, logger request_started e X-Request-id. Não há escrita SQLite nesse início. Método, query e corpo passam depois pelas validações atuais.
2. Passar o port ao chat. Erros anteriores ao início do turno produzem trace vazio e metricsStatus=not_started. Não usar campos brutos do body para preencher metadata de conversa/usuário.
3. Capturar eventos e atualizações conhecidas durante a execução. Um callback de observação não chama I/O de SQLite nem devolve erro ao nó. Falhas de projeção/capacidade são registradas no handle, sem repetir efeitos.
4. Na conclusão, erro ou abort observado, escolher o resultado público preparado e selar o handle uma única vez. Selagem congela o prefixo, valida/projeta métricas/payloads e ignora callbacks tardios. Cancelamento/prazo durante modelo pendente não espera dependência que ignore signal para coletar uma resposta tardia.
5. O serviço salva o agregado sincronamente em transação. Sob P-2, uma falha impede resposta 200 e vira REQUEST_STORAGE_ERROR ou REQUEST_OBSERVATION_ERROR/500 com o mesmo ID. Registrar request_storage_error apenas com metadados, seguido de um único request_finished com o resultado que será preparado para o transporte. Não tentar salvar novamente o atendimento de erro dentro do mesmo Store que falhou.
6. Se a confirmação funcionar e o transporte ainda estiver disponível, devolver resposta/erro original acrescido de requestId. Preservar diagnósticos de fallback existentes; remover listener de close e liberar o handle. Se já indisponível, não escrever JSON nem status artificial.

**Fronteira a revisar com RF-6/RF-15:** o snapshot é confirmado antes de enviar a resposta por causa de P-2. Por isso httpStatus descreve o status preparado, identificado por httpStatusKind=prepared; não comprova entrega ao cliente. Se desconexão é observada antes da selagem, outcome=cancelled e status nulo. Uma desconexão posterior impede a escrita, mas não reabre o snapshot imutável. Esse limite de P-5 está explícito na [spec](./spec.md); se for necessário comprovar entrega ou atualizar cancelamento após commit, rever o escopo/protocolo antes da implementação. Não prometer uma transação entre SQLite e socket.

durationMs mede do ingresso à selagem, por relógio monotônico; não inclui commit ou transmissão. latencyMs continua sendo a latência do turno, congelada ao término do serviço. Horários UTC e duração não dependem de ordenar eventos por relógio de parede.

## 4. Captura causal, métricas e resumo

O ledger de emissão pertence ao turno e pode alimentar tanto o trace público quanto o port HTTP. Manter o reducer do grafo como consumidor dos deltas, sem emitir logs novamente ao percorrer resultado/delta. Não deduplicar por conteúdo, pois eventos iguais podem ser ocorrências diferentes.

| Evento | Dono/ponto proposto |
| --- | --- |
| route | Grafo/serviço após decisão ou override válidos, antes de executar a estratégia. |
| action | Após validar todo o lote/IDs e antes do primeiro efeito; intenção não comprova execução. |
| observation | Dentro do loop de ferramentas, imediatamente ao conhecer cada resultado, antes de checagem posterior que possa lançar. Após selagem, resultado tardio é ignorado. |
| fallback | Admissão física da reserva em [TurnModel](../../src/llm/model.ts); o ledger geral também fornece o subconjunto usado no diagnóstico 015, sem emissão dupla. |
| summarize | Callback por consumidor proprietário, na confirmação do resumo; não esperar prepare/contexto retornar para observar commit já conhecido. |
| answer | Candidata validada no nó resposta; emissão pública/observada final promovida por ConversationChat somente após validar resultado e confirmar append do par. O texto não é logado. |

A mudança de propriedade de answer preserva tipo/node/conteúdo da resposta de sucesso, mas evita indicar resposta finalizada quando append falhou. Atualizar runner, consumidores diretos, testes e exemplos afetados no mesmo desenho coerente. Um answer já confirmado no histórico não garante entrega de rede e não é apagado caso a persistência de observabilidade falhe depois.

Resumo compartilhado: guardar o port do consumidor que originou o trabalho, sem capturar um requestId global em callback de aplicação. Emitir uma vez após commit enquanto esse handle estiver aberto; consumidores shared não recebem evento artificial. Se o proprietário já foi selado/cancelado, o commit posterior não reabre seu snapshot nem é atribuído falsamente a outro turno. Preservar métricas e callbacks próprios do resumo; desativar a emissão duplicada do callback HTTP padrão quando o evento já seguir pelo logger do atendimento. CLI conserva sua apresentação atual.

Registrar contexto assim que a conversa for verificada/criada, antes da próxima espera. Atualizações de métricas vêm dos produtores reais: contadores no ChatExecution, custos no ContextMeter/TurnModel, contexto e uso de resumo na preparação. Na admissão física, sinalizar usage pendente antes do await; enquanto houver tentativa não concluída, promptTokens do snapshot é null. Uma rejeição externa pode vencer a microtask finally; não depender dela para evitar um zero/soma parcial falsos. No finally do turno, congelar a latência e o último estado conhecido antes de fechar execução.

Não reconstruir counters a partir de action/observation ou tamanho do trace. No local, LLM é conhecido como zero; ferramenta do interpretador que não tem contador físico atual fica null, sem inventar instrumentação/consumo. Na falha, modelUsed final é null e metricsStatus é partial/not_started conforme o caso; identidade não é inferida da última reserva tentada.

## 5. Consistência e recursos SQLite

- Abrir pelo caminho já resolvido pela composição (OPSPILOT_DB, padrão existente), com conexão do RequestStore independente; não unir transação de observabilidade à de conversa/operações. conversationId é vínculo lógico opcional, sem FK às tabelas de outra dependência/injeção.
- Criação idempotente das duas tabelas, CHECKs para domínios fechados, PK requestId e PK(requestId,seq), FK eventos → requests. Schema v1 e limites descritos em [dados](./data-model.md). Não alterar tabelas antigas nem usar schema_version/user_version global do banco para sobrescrever outras features.
- saveFinal valida todo o agregado antes de BEGIN IMMEDIATE, insere pai/filhos e confirma; erro reverte. Mesmo ID e snapshot idêntico é no-op; mesmo ID com dados diferentes é conflito de armazenamento, sem sobrescrita. Nunca usar INSERT OR REPLACE.
- get usa leitura consistente e ORDER BY seq ASC, valida o dado lido e acusa corrupção; não confundir falha de leitura com ausência. Queries e valores são parametrizados. busy_timeout de 1.000 ms limita espera da conexão, sem loop adicional de retry.
- Gate técnico inicial: provar tipos e suporte às funções JSON usadas pelos CHECKs no Node 22, integridade/rollback, reabertura e compatibilidade das tabelas. Isso será execução da fase de implementação, não foi realizado agora.

O servidor atual fecha recursos no evento close, mas isso pode ocorrer antes de a finalização assíncrona do atendimento terminar. Planejar registro das promessas de finalização: parar aceitação/abortar turnos, selar/finalizar observações abertas, aguardar esse registro e só então fechar o Store próprio. Não aguardar indefinidamente uma dependência ignorando abort, nem permitir callback tardio escrever em conexão fechada. Store/logger injetados externamente não são fechados pelo consumidor.

## 6. Logs e limites

stderr é o destino técnico padrão, preservando stdout da CLI. Campos e níveis fechados em [contratos](./contracts/README.md). Cada linha válida é serializada uma vez e enviada em um write; write(false) já aceitou a linha: aguardar drain para as próximas, sem reenviar a mesma.

Fila de até 512 linhas e 1 MiB; linha até 4 KiB. Se exceder capacidade ou ocorrer erro de sink, tryWrite sinaliza falha e contabiliza diagnóstico interno, sem afetar o chat/Store ou registrar recursivamente o próprio erro no mesmo sink. Não prometer entrega em destino indisponível. Flush no encerramento é limitado a 1.000 ms, injetável nos testes; não chamar end/destroy em process.stderr externo.

Captura: até 512 eventos, payload até 16 KiB serializados, answer permitido até 8 KiB UTF-8 e agregado até 1 MiB. Esses valores cobrem os limites atuais do grafo (inclusive rejeições que não consomem toolCalls). Conteúdo acima do limite é redigido com sinalização; excesso do conjunto/eventos gera erro de captura no fechamento, sem truncar e afirmar trace completo. Não elevar limites do chat ou introduzir variáveis de ambiente para acomodar observabilidade.

## 7. Arquivos afetados e testes

Novos caminhos são propostas; links abaixo são de arquivos existentes.

| Área | Alterações previstas |
| --- | --- |
| Domínio/Store | Novos `src/domain/request-observation.ts`, `src/store/request-store.ts`, `src/store/request-schema.ts`, `src/store/sqlite-request-store.ts`, mock em memória e testes. |
| Serviço/logger | Novos `src/service/request-observation.ts`, port/coletor em `src/service/turn-observation.ts`, `src/obs/logger.ts` e testes com sink/relógio fake. |
| HTTP | [server.ts](../../src/http/server.ts), [chat-routes.ts](../../src/http/chat-routes.ts), [errors.ts](../../src/http/errors.ts), nova rota `src/http/request-routes.ts`; corpo/header, erros pré-turno, consulta e lifecycle de shutdown. |
| Turno | [chat-contracts.ts](../../src/service/chat-contracts.ts), [conversation-chat.ts](../../src/service/conversation-chat.ts), [chat-context.ts](../../src/service/chat-context.ts), [chat-execution.ts](../../src/service/chat-execution.ts) e [grafo](../../src/graph/production-GraniteSpeechProcessor.ts): port/ledger e promoção da resposta após append. |
| Produtores | [model.ts](../../src/llm/model.ts), [tokens.ts](../../src/context/tokens.ts), [summary-coordinator.ts](../../src/service/summary-coordinator.ts), [local-chat-responder.ts](../../src/service/local-chat-responder.ts): pontos causais e disponibilidade de métricas. |
| Composição | [chat-application.ts](../../src/chat-application.ts), [index.ts](../../src/index.ts): Store/logger/serviço explícitos, preflight, propriedade e drain antes de close; [CLI](../../src/chat-cli.ts) só se necessário para preservar callback/apresentação. |
| Documentação/regressões | [README](../../README.md), artefatos 016 e testes existentes afetados; validar exemplos existentes que consumam os contratos alterados. Não corrigir rascunhos alheios. |

Os treze critérios são cobertos pela matriz do [quickstart](./quickstart.md), com node:test/tsx e Node 22. Fakes para modelos, IDs, relógio, Store e stream; SQLite :memory: e reabertura temporária; HTTP somente loopback. Sem chave, provedor real ou testes agora. Nenhum pacote novo, endpoint de listagem ou alteração de estratégia/resiliência.

## 8. Pendências e passagem de fase

Q-1/Q-2, revisões humanas da spec/premissas e deste plano permanecem abertas. Revisar também a fronteira de selagem/status preparado e os limites/projeções antes da implementação. Se Q-1 optar por metadata_only, answer/observation livres continuam ausentes do banco; se Q-2 optar por resposta degradada, atualizar explicitamente erro/precedência e aceites, sem toggle implícito.

Ordem técnica de referência: prova do Store → domínio/projeções → persistência/logger e ledger/ports → produtores/métricas → HTTP/GET → lifecycle/erros → integração e documentação. A [decomposição em 29 tarefas](./tasks.md) explicita dependências, gates e critérios verificáveis; nenhuma foi executada. Sem example.ts novo enquanto as interfaces não existirem; exemplos dos contratos são documentais.

## 9. Registro

Atualização de implementação: pedido posterior com exemplo de request.save/traceEvents.save/log.info autorizou executar as entregas técnicas. O serviço de observação confirma um agregado, em vez de gravar linhas independentemente no nó resposta; assim inclui validação, falha e cancelamento. O grafo emite eventos na origem e ConversationChat promove answer após append. O adaptador legado também emite na origem; resultados/deltas não são percorridos para reemitir eventos. Callback customizado de resumo permanece disponível; somente o logger padrão sem port é separado para preservar CLI sem duplicar o HTTP. Store verifica o DDL v1 existente sem reset e usa CHECKs derivados de schemas estáticos, com valores vinculados. Nenhuma dependência/variável de ambiente nova.

O campo userId explicitamente incluído no exemplo do usuário foi incorporado ao registro SQLite como identidade declarada validada/projetada, nullable; é excluído dos logs. O nome do evento de finalização segue request_finished e o sucesso persistido usa outcome=succeeded, conforme o contrato, em vez de introduzir o status livre ok. A sequência dos eventos é 1..N, atribuída na captura; não depende do índice de um forEach após a resposta.

Na validação, o cenário existente de porta/entrada excedeu seu prazo de forma repetida. A composição agora carrega a aplicação de chat dentro de startApplication, permitindo rejeitar argumentos inválidos antes de carregar grafo/adaptadores. O contrato assíncrono e a ordem de preflight antes dos recursos foram preservados; não se alterou prazo/assert dos testes.

Histórico do planejamento: plano e quatro complementos preparados em 2026-11-02; posteriormente, /speckit.task definiu 29 tarefas para revisão, inicialmente todas abertas. Essas duas fases foram somente documentais, sem testes/typecheck da 016. A implementação posterior e seus resultados são separados nas [evidências](./validation.md); os 349 testes anteriores da 015 não foram promovidos a validação desta feature. Q-1/Q-2 e revisões humanas, incluindo R-1, permanecem pendentes.
