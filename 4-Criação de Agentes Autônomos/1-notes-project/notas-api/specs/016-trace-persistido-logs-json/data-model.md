# Modelo de dados 016 — Trace persistido e logs JSON

Status: entidades, tabelas e projeções implementadas sob P-1/P-2 e R-1 após pedido explícito. O exemplo do comando de implementação acrescentou userId validado ao registro SQLite; ele continua excluído dos logs. Política/revisões humanas permanecem abertas; ver [evidências](./validation.md).

Referências: [spec](./spec.md), [plano](./plan.md), [pesquisa](./research.md), [contratos](./contracts/README.md), [validação](./quickstart.md).

## 1. Identidade, estados e relógios

Refinamento autorizado no exemplo de implementação: requests tem também user_id TEXT nullable, exposto como request.userId. É preenchido exclusivamente com userId validado pelo serviço de conversa, até 128 caracteres, sem NUL ou padrões conhecidos de segredo; caso não conhecido/seguro fica null, com flags quando removido. Não é identidade autenticada, não vira chave do request e nunca entra no logger. Erros anteriores à validação não copiam body para esse campo. No agregado, RequestRecord inclui obrigatoriamente userId (string permitida ou null).

requestId: string UUID v4 canônica em minúsculas, gerada pelo servidor; função de geração injetável para testes. Schema Zod valida geração/entrada de consulta sem converter um ID arbitrário em outro válido. O corpo de /chat continua no schema atual, sem requestId de entrada. IDs recebidos em header não são adotados.

Handle interno: open → sealed → committed ou persistence_failed. Só open recebe eventos/atualizações; seal é idempotente e fixa um único snapshot/result promise. Não existem linhas running/sealed nas tabelas. Cancelamento observado antes de seal pode determinar outcome=cancelled; callbacks/respostas posteriores são ignorados. Nunca reutilizar handle entre atendimentos.

Timestamps são ISO UTC com milissegundos; durationMs usa tempo monotônico do início à selagem. finishedAt é coerente com startedAt + duração medida, evitando ordenação inválida por ajuste do relógio de parede. occurredAt não determina a ordem do trace: seq a determina. Duração exclui commit/rede, e latencyMs do turno é medida separadamente.

## 2. RequestSnapshot — requests

Os nomes camelCase são do domínio/JSON; snake_case são propostas das colunas. Todas as entradas/leituras são validadas com schemas Zod estritos.

| Campo JSON / coluna | Tipo/regra |
| --- | --- |
| requestId / request_id | TEXT PK NOT NULL; UUID v4 canônica. |
| schemaVersion / schema_version | INTEGER NOT NULL, CHECK = 1. Versão desta observação, sem alterar user_version global. |
| startedAt / started_at | TEXT NOT NULL, ISO UTC válido. |
| finishedAt / finished_at | TEXT NOT NULL, ISO UTC coerente com selagem. |
| durationMs / duration_ms | REAL NOT NULL, finito e não negativo, limitado a inteiro seguro para serialização. |
| outcome | TEXT NOT NULL, CHECK succeeded/failed/cancelled. Resultado de processamento observado até selagem, não confirmação de entrega. |
| httpStatus / http_status | INTEGER nullable. Sucesso preparado: 200; erro preparado: 400..599; indisponibilidade de transporte: null. |
| httpStatusKind / http_status_kind | TEXT NOT NULL, CHECK prepared/not_applicable. CHECK cruzado com nulabilidade e outcome; cancelled usa not_applicable/null. |
| mode | TEXT nullable, CHECK local/llm quando presente; somente quando modo de execução for conhecido. |
| conversationId / conversation_id | TEXT nullable; UUID de conversa já verificada/criada pelo serviço, não copiado de body inválido. Vínculo lógico, sem FK à Store de conversa. |
| errorCode / error_code | TEXT nullable do registro fechado de códigos públicos; sucesso usa null, cancelamento usa REQUEST_CANCELLED. Não persistir mensagem/detalhes/cause. |
| metricsStatus / metrics_status | TEXT NOT NULL, CHECK not_started/partial/complete. |
| metrics / metrics_json | TEXT NOT NULL, JSON objeto válido, whitelist abaixo. Não guardar um Record arbitrário. |
| payloadPolicy / payload_policy | TEXT NOT NULL, CHECK sanitized_trace/metadata_only; escolha de composição condicionada a Q-1, sem campo ou toggle HTTP. |
| metadataRedacted / metadata_redacted | INTEGER booleano CHECK 0/1. Indica remoção de identificador/código inválido da projeção. |
| metadataRedactionReason / metadata_redaction_reason | TEXT nullable, CHECK policy/secret_pattern/size_limit/invalid_metadata; consistente com metadataRedacted. |
| traceCount / trace_count | INTEGER NOT NULL, CHECK 0..512; conferir tamanho e sequência do conjunto no agregado. |

No caso de gravação malsucedida, não existe snapshot final daquele ID. REQUEST_STORAGE_ERROR/REQUEST_OBSERVATION_ERROR são diagnósticos preparados em memória/HTTP/log, não linhas fictícias tentando relatar a falha no mesmo Store.

### Métricas conhecidas

O objeto possui os campos abaixo, todos explicitamente nullable. Null representa desconhecido/inaplicável; metricsStatus explica a disponibilidade do conjunto. Não substituir valor desconhecido por 0.

| Campo | Validação quando conhecido |
| --- | --- |
| llmCalls | Inteiro 0..10, envios físicos admitidos do turno. Local sem LLM pode ser 0. |
| toolCalls | Inteiro 0..20, contador real do agente. Local não instrumentado usa null. |
| latencyMs | Número finito não negativo, congelado ao concluir/cancelar o turno; não derivar de durationMs. |
| promptTokens | Inteiro seguro não negativo ou null; null enquanto houver usage pendente ou envio sem usage válido. |
| contextBreakdown | Schema atual de estimativa por fonte, ou null; não recalcular a partir de logs/eventos. |
| contextPruning | Schema atual de contagens de cortes, ou null. |
| historyMessages | Inteiro 0..8, ou null. |
| recalledMemories | Inteiro 0..3, ou null. |
| summaryCalls | Inteiro 0..4, ou null; separado do contador LLM principal. |
| summaryPromptTokens | Uso real seguro não negativo, ou null. |
| summaryStatus | Enum existente disabled/not_due/updated/shared/cooldown/failed/conflict, ou null. |
| route | Enum react/planExecute/reflect, ou null. |
| routeReason | Apenas frase pública aprovada coerente com route/override, ou null; sem reason livre do modelo. |
| modelUsed | Identificador técnico seguro da resposta final válida ou null. Em falha/cancelamento, null; no local, null. |

not_started: turno não iniciou, campos de métricas não medidos ficam null. partial: turno iniciou mas não completou a resposta; valores realmente conhecidos permanecem. complete: conclusão do serviço conhecida, com null ainda permitido para usage ausente/campo não medido. Complete não é garantia de rede nem de que todo campo tem valor.

Snapshot de métricas é publicado nos pontos de alteração; admissão sinaliza tentativa pendente antes do await. Se abort vencer o finally, o último snapshot ainda marca promptTokens como desconhecido. Selagem não consulta estado que possa ser modificado por resposta tardia.

## 3. PersistedTraceEvent — trace_events

| Campo JSON / coluna | Tipo/regra |
| --- | --- |
| request_id | TEXT NOT NULL, FK requests(request_id), sem deleção por esta feature. Não precisa repetir no array de GET, já vinculado pelo agregado. |
| seq | INTEGER NOT NULL, 1..512; PK composta (request_id, seq); sequência contígua 1..traceCount validada no agregado. |
| occurredAt / occurred_at | TEXT NOT NULL, ISO UTC observado na emissão. Timestamps iguais são válidos. |
| type | TEXT NOT NULL, CHECK route/action/observation/answer/summarize/fallback. |
| node | TEXT NOT NULL, CHECK dos NodeIds atuais e associação com type. |
| payload / payload_json | TEXT NOT NULL, JSON objeto válido, até 16 KiB serializados, schema discriminado por type. Não repete type/node. |
| redacted | INTEGER booleano CHECK 0/1. |
| redactionReason / redaction_reason | TEXT nullable do mesmo enum policy/secret_pattern/size_limit/invalid_metadata; coerente com redacted. |

Mapeamento SQL obrigatório: route → roteador; action → react/executarPlano/reflect; observation → ferramentas; answer → resposta/local; summarize → contexto; fallback → roteador/react/planExecute/executarPlano/reflect/revisar. Não aceitar type/node só por serem válidos separadamente.

### Payloads permitidos e sanitização

| Type | Payload sanitizado proposto |
| --- | --- |
| route | route, reason pública aprovada, override. Reason não aprovada é null, com redacted. |
| action | callId e tool canônica/unknown_tool; sem function.arguments. |
| observation | callId, tool, status success/rejected/error, code público opcional/nulo. Message livre e value não são persistidos. |
| answer | content permitido sob sanitized_trace, ou null por política/sanitização; metadata_only sempre omite conteúdo via null e marca policy. |
| summarize | conversationId, revision, throughSeq, messageCount e estimatedSummaryTokens nos limites existentes; sem texto do resumo. |
| fallback | inferenceId, fromModel, toModel, reason do enum fechado e primaryAttempts; sem exceção ou justificativa livre. |

Projeção pura: selecionar campos antes de serializar, validar o payload resultante e registrar redacted/redactionReason. Não clonar indiscriminadamente um evento com campos desconhecidos. Identificadores técnicos permitidos têm até 256 bytes, caracteres ASCII próprios de IDs (letras/dígitos e separadores . _ : / @ + -), sem espaços/controles ou padrões conhecidos de segredo. Se inseguros, omitir como null e marcar remoção; não truncar, inventar um ID efetivo ou publicar hash do conteúdo. A sequência do evento e o vínculo do registro permanecem íntegros mesmo quando um identificador de correlação é redigido.

Answer sob P-1: no máximo 8 KiB UTF-8 e payload final dentro de 16 KiB após escapes JSON. Campo que excede limite ou contém padrão conhecido de segredo é removido por inteiro (content=null); não cortar texto e aparentar resposta completa. Reusar os padrões de containsSecret como base e cobrir tokens conhecidos que precisem de regra observacional adicional, sem mudar regras de aprendizado por efeito lateral. Essa detecção não certifica ausência universal de segredo/PII em texto livre; Q-1 e a revisão da política continuam indispensáveis.

Se múltiplas regras ocorrerem, redactionReason usa precedência secret_pattern → size_limit → invalid_metadata → policy, sem incluir o conteúdo removido. Campos excluídos estruturalmente nunca chegam ao logger. A resposta original do chat não é alterada pela projeção SQLite.

## 4. Constraints, transação e leitura

Propor CREATE TABLE IF NOT EXISTS para as duas tabelas, em transação de inicialização, e PRAGMA foreign_keys habilitado na conexão. A PK composta já atende leitura por request_id/seq; sem índices para listagem não solicitada. Domínios fechados nas colunas usam CHECK, inclusive nulabilidade explícita.

JSON usa json_valid, json_type e caminhos conhecidos com json_extract nos CHECKs de enums/tipos do payload/métricas. Condições devem tratar ausência/null explicitamente, sem subquery em CHECK. Schemas Zod estritos e validação cruzada do agregado complementam os CHECKs; não os substituem. Gate offline deve provar funções disponíveis, SQL direto inválido, chaves, type/node e nulabilidade no Node 22. Não criar extensões carregáveis.

saveFinal: validar agregado inteiro e tamanho ≤1 MiB; BEGIN IMMEDIATE; se requestId inexistente, inserir pai e eventos com parâmetros vinculados; COMMIT. Em falha, ROLLBACK e erro de domínio sanitizado. ID existente com agregado idêntico é no-op; com conteúdo diferente é conflito de armazenamento. Não gerar novo ID, deletar/reinserir ou chamar negócio para recuperar gravação.

get: ler agregado em snapshot consistente, eventos ORDER BY seq ASC, parsear JSON e revalidar schemaVersion/política/sequência/count. Corrupção/incompatibilidade não é 404 nem coleção vazia; é REQUEST_STORAGE_ERROR/500. Não alterar dado durante consulta. Schema existente incompatível falha sem reset/migração destrutiva.

## 5. Limites e códigos

Até 512 eventos, 16 KiB por payload e 1 MiB por agregado. O limite cobre a topologia atual: rejeições de ferramentas podem gerar muitos eventos sem consumir toolCalls, por isso não limitar trace apenas a vinte ferramentas. Se conjunto/captura exceder capacidade, marcar erro de observação, selar sem sucesso persistido e aplicar P-2; sem truncamento silencioso ou aumento de budgets.

Registro fechado de códigos proposto para projeções: VALIDATION_ERROR, INVALID_URL, INVALID_QUERY, METHOD_NOT_ALLOWED, UNSUPPORTED_MEDIA_TYPE, INVALID_BODY, BODY_TOO_LARGE, INVALID_JSON, CHAT_STRATEGY_UNAVAILABLE, CONVERSATION_NOT_FOUND, CONVERSATION_STORAGE_ERROR, EMBEDDING_UNAVAILABLE, MEMORY_STORAGE_ERROR, CONTEXT_BUILD_ERROR, LLM_PROVIDER_ERROR, MODEL_UNAVAILABLE, CHAT_TIMEOUT, CHAT_EXECUTION_LIMIT, INCIDENT_NOT_FOUND, SERVICE_NOT_FOUND, OPS_STORAGE_ERROR, TASK_NOT_FOUND, REQUEST_CANCELLED, REQUEST_STORAGE_ERROR, REQUEST_OBSERVATION_ERROR e INTERNAL_ERROR. Códigos não reconhecidos projetam INTERNAL_ERROR e sinalizam metadataRedacted; corpo de erro original mantém tradução da borda, quando não substituído por P-2. Manter paridade de registry/Zod/CHECK em teste.

## 6. Recursos e mutabilidade

Um handle/ledger pertence a uma tentativa HTTP; um Store/logger pode atender vários handles, sem lastRequestId global. Conexão própria é fechada após drain de finalizações; conexão injetada externamente não é fechada. sqlite :memory: de Stores distintos não cria compartilhamento implícito de tabelas; testes injetam explicitamente o RequestStore desejado.

Snapshot confirmado é imutável. Não há status delivered nem atualização de métricas depois do commit. Requests em execução/abort abrupto antes do commit podem não existir na consulta. Desconexão após commit não prova falha de processamento nem pode ser descrita como entrega confirmada.
