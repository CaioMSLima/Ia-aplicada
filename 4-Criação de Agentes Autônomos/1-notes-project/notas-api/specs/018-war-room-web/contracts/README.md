# Contratos propostos 018 — War Room

Status: contratos implementados pela feature 018, revisão formal pendente. Ver [evidências](../validation.md).
Referências: [plano](../plan.md), [dados](../data-model.md), [spec](../spec.md), [pesquisa](../research.md).

## 1. Regras gerais

Base da UI /opspilot/ e base da API independentes. Com API https://api.exemplo.test/gateway/, caminhos relativos chat, requests/{id} e approvals/{id} preservam gateway/. O browser só constrói rotas conhecidas; não segue destino de decisão arbitrário de resposta.

JSON UTF-8, resposta segura sem HTML executável. Erros preservam envelope error.code/error.message e details quando permitido pela borda. X-Request-id e requestId do chat devem coincidir; divergência é erro de contrato. Guardar requestId disponível também nos erros; não inventá-lo quando falhar antes da rota.

## 2. POST /chat

Entrada existente message/userId/conversationId/strategy; campo aditivo approvalMode literal required. UI sempre envia required. Ausente mantém comportamento legado; outros valores ou campos desconhecidos → 400 VALIDATION_ERROR.

Exemplo documental de entrada:
```json
{
  "message": "abra um incidente medium do checkout",
  "userId": "war-room-example",
  "approvalMode": "required"
}
```

200: mantém answer, action nullable, data, mode local/llm, conversationId, metrics e trace opcional, mais requestId da borda. Não introduzir status obrigatório no contrato legado.

202: mesmos campos de resposta de chat, action null e data null, answer determinístico informando pendência, mais approval e approvalToken. Nenhuma alteração operacional executada. proposal summary é texto seguro criado pelo servidor, não instrução executável.

Exemplo documental de campos adicionais da resposta 202 (os demais campos de chat continuam obrigatórios pelo schema):
```json
{
  "approval": {
    "id": "22222222-2222-4222-8222-222222222222",
    "sourceRequestId": "11111111-1111-4111-8111-111111111111",
    "conversationId": "33333333-3333-4333-8333-333333333333",
    "state": "pending",
    "tool": "open_incident",
    "summary": "Abrir incidente medium para checkout",
    "target": "checkout",
    "consequences": "Cria um registro de incidente; não executa remediação.",
    "createdAt": "2026-11-05T12:00:00.000Z",
    "expiresAt": "2026-11-05T12:15:00.000Z",
    "decision": null,
    "execution": { "status": "not_started", "result": null, "errorCode": null }
  },
  "approvalToken": "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
}
```

Token acima é fixture sem autoridade real, não segredo de ambiente. Na implementação gerar 32 bytes criptográficos em base64url sem padding (43 caracteres). Não emitir token em GET, error ou trace. Header Cache-Control: no-store em 202 e respostas de aprovação.

Um 202 sem approval válido não habilita botões. 200 com proposta inesperada não é silenciosamente tratado como aprovação: erro de contrato. Erros atuais do chat permanecem; mensagem não autorizada nunca gera proposta mutável.

## 3. GET /approvals/{id}

Novo. Requer Authorization: Bearer <approvalToken>. Sem query; id UUID validado. Resposta 200: { approval: <projeção pública> }. Mesmo shape público do 202, com state atualizado e sem token/hash.

State pending/expired/approved/denied; decision null/approve/deny conforme estado; execution.status not_started/succeeded/failed. approved inclui decidedAt ISO e resultado de incidente validado em caso succeeded; failed contém result null e errorCode sanitizado. denied inclui decidedAt e not_started; pending/expired omitem decidedAt.

Consulta é read-only: expired é calculado sem escrita, não chama modelo, não registra novo chat, não executa ação. Token e ID devem corresponder à mesma proposta; userId não substitui o token.

## 4. POST /approvals/{id}/decision

Novo. Authorization obrigatório; Content-Type application/json. Sem query. Corpo estrito:
```json
{ "decision": "approve" }
```
Ou:
```json
{ "decision": "deny" }
```

Nunca aceitar tool/args, conversationId, URL de callback ou resultado enviados pelo cliente. Token vincula a proposta; apenas a escolha é entrada mutável.

200: { approval: <projeção pública> }, após COMMIT. Aprovar retorna state approved e execução succeeded/failed; negar retorna state denied e nenhuma alteração no incidente. Falha conhecida de domínio é execução failed dentro de decisão aprovada, sem alegar sucesso operacional; falha de banco faz rollback e retorna 500.

Repetição da mesma decisão → 200 e mesmo resultado comprometido. Decisão oposta após decisão final → 409 APPROVAL_ALREADY_DECIDED. Proposta ainda pendente no limite expiresAt → 410 APPROVAL_EXPIRED. Uma proposta já decidida não expira retroativamente.

Após perda da resposta, UI faz GET autorizado. Se approved/denied, aplica resultado; se pending, oferece repetir a escolha explicitamente; se indisponível, mantém resultado desconhecido e nenhuma repetição automática do POST. Repetição manual permanece segura para a MESMA proposta.

## 5. Erros novos de aprovação

| Status | Código | Regra |
| --- | --- | --- |
| 400 | VALIDATION_ERROR / INVALID_QUERY | ID/corpo/query inválidos; não alterar proposta |
| 401 | APPROVAL_TOKEN_REQUIRED | Bearer ausente ou malformado |
| 404 | APPROVAL_NOT_FOUND | ID inexistente ou capability inválida, mensagem igual |
| 405 | METHOD_NOT_ALLOWED | Método incorreto, Allow da rota |
| 409 | APPROVAL_ALREADY_DECIDED | Decisão oposta à persistida |
| 410 | APPROVAL_EXPIRED | Nenhuma decisão possível para pendência vencida |
| 415 | UNSUPPORTED_MEDIA_TYPE | POST de decisão sem JSON |
| 500 | APPROVAL_STORAGE_ERROR | Sem SQL/stack/token; estado deve ser consultado |
| 500 | INTERNAL_ERROR | Erro inesperado sanitizado |

Códigos de falha operacional permitidos em execution.errorCode: INCIDENT_NOT_FOUND, SERVICE_NOT_FOUND e VALIDATION_ERROR; exceções inesperadas/armazenamento causam rollback. Expiração/token/409 não entram como falha de LLM. GET/POST de aprovação não geram registros de chat em /status nesta feature.

## 6. GET /requests/{requestId} e trace

Existente: snapshot { request, trace }, preservado em v1; nova variante request.schemaVersion 2 para modo required, mesmos campos, sucesso 200/202. IDs únicos entre versões e consulta sanitizada.

Trace inline: objetos discriminados por type com campos no nível do evento. Trace persistido: seq/occurredAt/type/node/payload/redacted/redactionReason. Não usar o mesmo cast. Projetar para view model sem mudar ordem, sem preencher null e sem restaurar payload ocultado.

Conhecidos: route/action/observation/answer/summarize/fallback. Tipo futuro pode ser exibido como não suportado; metadados e strings sempre texto seguro. Observação pendente não é status success: action sem observation pode corresponder ao gate de aprovação. Snapshot pode ocultar texto de answer e reason conforme política.

202 e respostas de aprovação usam no-store; o frontend guarda somente cache transitório do trace, associado a apiBase+requestId. Ausência de requestId não pode disparar busca por outro turno.

## 7. CORS no servidor da API

Config proposta OPSPILOT_CORS_ORIGINS como JSON array. Valor de desenvolvimento ilustrativo:
```json
["http://127.0.0.1:5173", "http://127.0.0.1:4173"]
```

Não assumir localhost equivalente a 127.0.0.1; porta também faz parte da origem. Origem de produção precisa de configuração explícita. A origem nunca inclui /opspilot/.

Para origem permitida, preservar/emendar Vary: Origin, emitir Access-Control-Allow-Origin exato e Access-Control-Expose-Headers: X-Request-id, inclusive nos erros. Preflight: validar pathname, Origin, Access-Control-Request-Method e cabeçalhos; GET/POST por rota, cabeçalhos Content-Type/Authorization, retornar 204. Rejeitar Origin desconhecida com 403 e sem ACAO; método não permitido 405; rota desconhecida 404. Cabeçalho não autorizado → 403. Preflight não lê corpo, abre conversa, gera snapshot ou executa decisão. Sem cookies/Allow-Credentials; Fetch credentials omit.

Request sem Origin continua o comportamento atual. Para origens permitidas, o erro sanitizado de rota/validação continua legível ao browser. Não usar mode no-cors, wildcard nem proxy de desenvolvimento como substituto da política do backend.

## 8. Configuração web

API padrão location.origin normalizada com barra final. Settings permite URL HTTP(S) com prefixo; rejeita userinfo/query/hash. Em página HTTPS, API HTTP bloqueada pelo navegador deve gerar orientação sobre conteúdo misto; nenhuma tentativa de contorno. URL inválida/Cancel conserva preferência antiga; Save muda geração e reinicia contexto. Preferência local não inclui token/chave de modelo.

Os contratos novos foram implementados e validados sob /speckit.implement; a revisão formal permanece pendente. Os exemplos JSON são documentais e não representam chamadas executadas. As rotas atuais e os testes reais estão registrados nas evidências.


## Implementação autorizada e estado atual

Atualização de 2026-11-05: /speckit.implement autorizou executar o desenho de backend integrado e frontend. Os trechos acima preservam o planejamento e seu histórico; o comportamento entregue e os ajustes efetivos estão nas [evidências](../validation.md). Revisões humanas formais não foram marcadas.

A implementação usa gate isolado por AsyncLocalStorage, ApprovalStore transacional na conexão de operações, snapshots v2 aditivos e CORS com exceção para mesma origem. A UI usa React 19.3.1/Vite 8.3.6. O harness de navegador usa o runner nativo Playwright; testes puros e backend usam node:test. A interface está disponível com os comandos do [README web](../../../web/README.md).
