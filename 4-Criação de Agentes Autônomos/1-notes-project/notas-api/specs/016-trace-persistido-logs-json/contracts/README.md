# Contratos 016 — Trace persistido e logs JSON

Status: contratos implementados sob P-1/P-2 e R-1, após /speckit.implement. Q-1/Q-2 e revisões humanas permanecem abertas. Resultados em [evidências](../validation.md).

Referências: [spec](../spec.md), [plano](../plan.md), [dados](../data-model.md), [pesquisa](../research.md), [validação](../quickstart.md), [contratos anteriores](../../015-resiliencia-modelo/contracts/README.md).

## 1. /chat: entrada e resposta

POST /chat mantém o body existente: message, userId, conversationId opcional e strategy opcional. requestId não é campo novo de entrada. Header X-Request-id recebido é ignorado para geração/correlação; não é idempotência. Cada tentativa recebe UUID v4 canônica nova antes de validar método/query/body.

Toda resposta JSON dessa rota acrescenta requestId no primeiro nível e header X-Request-id igual. Campos e status atuais são preservados, exceto erro de observabilidade sob P-2. Allow, Connection e demais headers de erro não devem sobrescrever o ID. Não depender da capitalização do header no cliente.

Fragmento documental de sucesso (campos atuais omitidos apenas para brevidade):

```http
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
X-Request-id: 2f1d6930-36a5-4d80-9aec-55be2de6d823
```

```json
{
  "requestId": "2f1d6930-36a5-4d80-9aec-55be2de6d823",
  "answer": "Há dois alertas críticos.",
  "conversationId": "a3cf4c4d-7646-4242-bdbb-c0c894ebdf6b",
  "metrics": { "modelUsed": "modelo-efetivo", "promptTokens": null }
}
```

Erro de validação conserva error e acrescenta requestId; detalhes atuais não são automaticamente persistidos/logados. Erros 502/503/422/504 mantêm diagnostics.trace de fallback quando já previsto na 015, sem ampliá-lo para payloads brutos. Erros de corpo/método capturados antes do turno também têm ID. Socket já encerrado não recebe JSON artificial.

### Precedência sob P-2

| Situação | Resultado preparado |
| --- | --- |
| Chat e saveFinal bem-sucedidos | 200 original + requestId. |
| Chat falhou e saveFinal funcionou | Erro/status original + requestId. Snapshot guarda prefixo conhecido. |
| Capture inválida/excesso do agregado | 500 REQUEST_OBSERVATION_ERROR, mensagem fixa “Não foi possível registrar a observação da requisição.” + requestId. Nenhum snapshot terminal parcial. |
| saveFinal falhou, inclusive após erro original | 500 REQUEST_STORAGE_ERROR, mensagem fixa “Não foi possível persistir a observação da requisição.” + requestId. Log guarda códigos/resultado original permitido, sem cause. |
| Desconexão/abort antes da selagem | Snapshot cancelled, httpStatus=null/httpStatusKind=not_applicable; não forçar resposta. |
| Desconexão depois de commit | Não enviar em socket fechado e não reabrir snapshot; status persistido é explicitamente preparado, não entregue. |
| Falha apenas do logger | Preservar processamento/SQLite/resposta; sem retry do negócio ou recursão de logs. |

Se Q-2 escolher resposta degradada, rever esta matriz e aceites antes de implementar. Um 500 de observabilidade pode ocorrer depois de histórico/ferramenta já confirmados; não autoriza retry automático da mensagem nem significa rollback. Se save falhou, GET pode retornar 404; não inventar registro de erro no mesmo Store indisponível.

## 2. GET /requests/:id

Somente GET no item com UUID v4 canônica; sem query. Não há /requests de listagem. ID inválido →400 VALIDATION_ERROR; UUID válida sem snapshot →404 REQUEST_NOT_FOUND, mensagem “Requisição não encontrada.”; método incompatível →405 METHOD_NOT_ALLOWED/Allow: GET; query não suportada →400 INVALID_QUERY; falha/corrupção de leitura →500 REQUEST_STORAGE_ERROR sanitizado. No GET, não gerar novo registro de request nem reutilizar ID consultado como se fosse uma nova tentativa de chat.

200 retorna objeto estrito com request (registro e métricas) e trace (array ordenado). A política de payload acompanha o registro. Exemplo documental completo de erro pré-turno, sem conteúdo livre e sem eventos:

```json
{
  "request": {
    "schemaVersion": 1,
    "requestId": "2f1d6930-36a5-4d80-9aec-55be2de6d823",
    "startedAt": "2026-11-02T12:00:00.000Z",
    "finishedAt": "2026-11-02T12:00:00.005Z",
    "durationMs": 5,
    "outcome": "failed",
    "httpStatus": 400,
    "httpStatusKind": "prepared",
    "mode": null,
    "userId": null,
    "conversationId": null,
    "errorCode": "INVALID_JSON",
    "metricsStatus": "not_started",
    "metrics": {
      "llmCalls": null,
      "toolCalls": null,
      "latencyMs": null,
      "promptTokens": null,
      "contextBreakdown": null,
      "contextPruning": null,
      "historyMessages": null,
      "recalledMemories": null,
      "summaryCalls": null,
      "summaryPromptTokens": null,
      "summaryStatus": null,
      "route": null,
      "routeReason": null,
      "modelUsed": null
    },
    "payloadPolicy": "sanitized_trace",
    "metadataRedacted": false,
    "metadataRedactionReason": null,
    "traceCount": 0
  },
  "trace": []
}
```

Fragmento documental de item de trace sob metadata_only ou após remoção de conteúdo:

```json
{
  "seq": 4,
  "occurredAt": "2026-11-02T12:00:01.000Z",
  "type": "answer",
  "node": "resposta",
  "payload": { "content": null },
  "redacted": true,
  "redactionReason": "policy"
}
```

seq, e não timestamp/node, define a ordem. GET não chama modelo, recall, ferramenta ou aprendizado, não recalcula métricas e não emite de novo trace_event/request_started de /chat. Dados são do snapshot confirmado, sem comprovar recebimento pelo cliente. Não criar autenticação ou exportação por este contrato; servidor mantém a fronteira local existente.

## 3. Contratos internos conceituais

Interfaces locais disponíveis; detalhes tipados nos serviços/Store/logger:

- RequestStore: saveFinal(snapshot) confirma pai/eventos atomicamente; repetição idêntica é no-op, divergência de ID é erro; get(requestId) retorna agregado validado ou ausência, sem mascarar falha; close respeita propriedade.
- RequestObservationService: begin cria handle com ID/tempos; finalize é uma única operação por handle, valida/projeta/sela/persiste e prepara resultado sanitizado; find valida consulta e usa Store. HTTP passa DTOs, sem SQL.
- TurnObservation: port opcional tipado em RunOptions para eventos, contexto e patches de métricas conhecidas; vinculado ao handle, sem métodos de Store/logger acessíveis aos nós. Após seal, callbacks são no-op; erro do port não reexecuta negócio.
- Logger: tryWrite aceita somente LogEntry validada de metadados, retorna aceite/falha sem lançar para o chat; flush tem prazo; close não encerra stream externo. Sink fake permite validar chunks/drain/error. Níveis incompatíveis com o evento são rejeitados.

Na composição HTTP, startApplication aceita requestStore/logger/observationOptions para testes e composição explícita. observationOptions.payloadPolicy é configuração interna, não campo HTTP ou variável de ambiente. O padrão operacional é sanitized_trace sob P-1. createTaskServer exige serviço de observação quando habilita chat; factory somente de tarefas mantém a forma anterior. closeServer é idempotente e aguarda finalizações antes do fechamento dos recursos próprios. Callbacks externos de resumo continuam disponíveis; a emissão padrão da CLI só ocorre sem port HTTP.

O userId do exemplo enviado no comando de implementação integra request.userId no SQLite/GET, após validação do serviço e projeção sanitizada. Não há novo campo de entrada: é o userId já obrigatório no chat. Se indisponível/inseguro, fica null. O campo não é incluído em nenhuma entrada JSONL e não significa autenticação do usuário.

O handle gera snapshot já sanitizado, sem reter body/prompt/headers. O logger recebe outra projeção, nunca o RequestSnapshot/PersistedTraceEvent inteiro.

## 4. JSONL de metadados

Envelope comum estrito: v=1, timestamp ISO UTC, level=info/warn/error, event e requestId UUID. Tipos de evento: request_started, trace_event, request_storage_error, request_finished. Sem campo message/objeto error/cause genérico.

| Event | Metadados adicionais permitidos |
| --- | --- |
| request_started | Nenhum conteúdo de input; método pode ser categorizado POST/OTHER se necessário, sem URL/query bruta. |
| trace_event | seq, type, node, redacted; callId/tool, status/code de observation, inferenceId/fromModel/toModel/reasonCode/primaryAttempts de fallback, route/override e contagens de resumo quando pertinentes. Sem payload/content/reason livre. Identificadores inseguros são omitidos. |
| request_storage_error | code REQUEST_STORAGE_ERROR/REQUEST_OBSERVATION_ERROR, originalOutcome/originalHttpStatus/originalErrorCode quando conhecidos; sem mensagem técnica/path/SQL. |
| request_finished | outcome, httpStatus/httpStatusKind, errorCode, durationMs, metricsStatus, persistence=committed/failed e contadores públicos conhecidos. Sem métricas arbitrárias do resultado. |

Exemplo de linha única; a resposta correspondente nunca aparece no log:

```json
{"v":1,"timestamp":"2026-11-02T12:00:00.500Z","level":"warn","event":"trace_event","requestId":"2f1d6930-36a5-4d80-9aec-55be2de6d823","seq":2,"type":"fallback","node":"react","inferenceId":2,"fromModel":"primario","toModel":"reserva","reasonCode":"upstream","redacted":false}
```

Regra fixa de níveis: request_started usa info; trace_event usa warn em fallback ou observation rejected/error e info nos demais; request_finished usa info no sucesso, warn em cancelamento/erro 4xx e error em erro 5xx; request_storage_error usa error. Definir nível por função pura, sem aceitar level arbitrário de produtor. Uma única emissão de evento gera no máximo um write da linha; nova consulta ou callback de aplicação não a duplica.

Fila limitada a 512 linhas/1 MiB, linha ≤4 KiB; write(false) já admitiu a linha e pausa próximas até drain. Overflow/erro é falha do destino: não bloquear resposta/Store, não reenviar linha já aceita e não tentar logar recursivamente pelo mesmo sink. Contadores internos de falha podem ser inspecionados nos testes, sem endpoint novo ou promessa de entrega. Flush de shutdown até 1.000 ms, sem fechar stderr externo.

O booleano de tryWrite é admissão no logger (true ao admitir na fila ou no stream), não o booleano retornado pelo Writable. Portanto write(false) não transforma uma linha aceita em rejeição nem autoriza replay. Erro assíncrono posterior muda o diagnóstico interno, sem reenviar a linha ou mudar o resultado do chat. Não aguardar drain/flush no caminho da resposta; isso não torna preemptível um sink customizado que bloqueie sincronamente dentro de write.

## 5. Segurança, versão e compatibilidade

Projeção e sanitização em [dados](../data-model.md) são parte do contrato, não meros filtros de apresentação. Nunca devolver conteúdo bruto removido por erro de validação/leitura. Versionamento 1 identifica registro/política e não exige retropreencher requisições antigas sem observação.

Teste todos os códigos/formatos com entradas canário, newline, campos extras e dados inválidos no banco. A política de texto de answer sob P-1 é condicional: detecção de padrões conhecidos não garante ausência universal de informação sensível. Se a política escolhida mudar, revisar exemplos/schemas/aceites em conjunto e não ativar duas políticas por entrada HTTP.
