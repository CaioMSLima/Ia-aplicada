# Contratos — Agente com LLM e ferramentas

Status: implementados após /speckit.implement. Interfaces reais em src/llm/model-client.ts, src/service/chat-contracts.ts e src/domain/llm.ts.
Referências: [spec](../spec.md), [plano](../plan.md), [modelo](../data-model.md), [guia](../quickstart.md).

## Interfaces internas propostas

~~~ts
interface RunOptions { signal?: AbortSignal }
interface ChatStrategy {
  run(input: StrategyInput, options?: RunOptions):
    StrategyResult | Promise<StrategyResult>;
}
interface ChatHandler {
  respond(input: unknown, options?: RunOptions):
    ConversationAnswer | Promise<ConversationAnswer>;
}
interface ModelClient {
  complete(request: ModelRequest, options: { signal: AbortSignal }):
    Promise<ModelReply>;
}
interface ModelRequest {
  messages: ModelMessage[];
  tools: FunctionToolDefinition[];
}
type ModelReply =
  | { kind: "final"; content: string }
  | { kind: "tools"; message: AssistantToolMessage };
~~~

ModelMessage, FunctionToolDefinition e AssistantToolMessage seguem o [modelo](../data-model.md). Modelo e credencial são opções privadas do adaptador, não repetidos no contrato da estratégia. ModelReply é validado a partir do protocolo externo.

LlmChatStrategy é construída com client, tools e opções limits/clock; clock fornece relógio/agendador substituíveis para testes. A aplicação resolve ambiente só sem strategy injetada. LocalChatResponder permanece compatível mesmo sem usar segundo argumento.

Ampliar StrategyResult para mode local/llm. Trace opcional no resultado local e obrigatório no llm, com validação discriminada; schemas não devem remover trace como propriedade desconhecida. llm usa métricas obrigatórias llmCalls/toolCalls/latencyMs. ConversationChat continua calculando historyMessages, preservando outras métricas e usando append atômico.

## HTTP preservado

Entrada estrita: { message, conversationId? }, com as regras atuais de tamanho e UUID. Não aceitar userId, strategy, reflect ou configurações do provedor no body.

Sucesso ilustrativo:

~~~json
{
  "answer": "Seu nome é Caio.",
  "action": null,
  "data": null,
  "mode": "llm",
  "conversationId": "<UUID retornado pelo primeiro turno>",
  "trace": [{ "type": "answer", "content": "Seu nome é Caio." }],
  "metrics": {
    "llmCalls": 1,
    "toolCalls": 0,
    "latencyMs": 125,
    "historyMessages": 2
  }
}
~~~

Trace de ferramenta usa action { callId, tool } e observation { callId, tool, status, code?, message? }, sem argumentos/payloads privados. action/data no topo indicam última execução retornada com sucesso, ou null/null; não representam todo o trace. Não inventar métricas de tokens ou preços.

| Falha | HTTP/código proposto |
| --- | --- |
| Configuração automática inválida | Falha de startup; CHAT_CONFIGURATION_ERROR |
| Corpo inválido | 400 VALIDATION_ERROR existente |
| Conversa ausente | 404 CONVERSATION_NOT_FOUND existente |
| Transporte/status/JSON/estrutura OpenRouter | 502 LLM_PROVIDER_ERROR |
| Prazo do turno | 504 CHAT_TIMEOUT |
| Teto de chamadas/executações | 422 CHAT_EXECUTION_LIMIT |
| Falha de persistência de conversa | 500 CONVERSATION_STORAGE_ERROR existente |
| Falha interna de ferramenta/loop | 500 INTERNAL_ERROR |

Preservar envelope { error: { code, message, details? } }. Chave, prompt, request/response bruto do provedor e cause não são publicados. Retornos 401/402/429 do provedor não viram autenticação do cliente HTTP: são erro upstream sanitizado 502. Não há retry automático.

## Contrato da execução de ferramentas

Executar somente registro local e depois de JSON/schema/política. Nomes desconhecidos, argumentos inválidos e mutações sem autorização produzem observações UNKNOWN_TOOL/INVALID_TOOL_ARGUMENTS/MUTATION_NOT_AUTHORIZED. Erros de domínio usam códigos controlados existentes. IDs de chamada repetidos são erro estrutural 502, sem executar de novo.

Não repetir tentativa mutante com novo ID dentro do mesmo turno depois de uma execução efetiva. Comparar serviço/severidade ou UUID com a intenção atual aprovada pela política. Falta de autorização resulta em orientação para pedido explícito; não em ação silenciosa.

Execução externa de status recebe signal opcional como metadado interno, sem acrescentá-lo ao schema fornecido ao modelo. O adaptador deve estender check(input, signal?) e o callback da ferramenta para transportar sinal; chamadas existentes sem signal preservam comportamento.

## Cancelamento e confirmação

Sinal externo é combinado com deadline. Em desconexão HTTP, cancelar sem tentar enviar erro em socket fechado. Em timeout ativo, retornar 504 e não iniciar novas chamadas. Resultados tardios de fakes/transportes que ignorem abort são descartados; não chamar append depois.

Sucesso HTTP somente após geração final e append do par. Se ferramenta já gravou incidente e modelo falhar depois, o efeito continua no banco, sem par de conversa e sem replay automático. Esta feature não resolve idempotência distribuída.

## Entrega e limites observados

O registro consulta o cadastro local para derivar a política; métricas toolCalls representam as execuções pedidas pelo modelo, não leituras internas dessa preparação. O nome de ferramenta desconhecida é publicado como unknown_tool no trace, preservando o nome original somente na mensagem interna de chamada necessária à correlação. API externa de status aceita sinal opcional; sem sinal preserva a política anterior.

O guardrail é uma gramática restrita e não pretende reconhecer toda ordem em linguagem natural. Abertura aceita formas explícitas com severidade e serviço; resolução requer UUID no turno atual. Sem autorização, a chamada vira observação MUTATION_NOT_AUTHORIZED, sem execução. Alterações de domínio/Store não são duplicadas no agente.

Erros esperados de ferramenta são observações, portanto SERVICE_NOT_FOUND pode ser seguido de resposta explicativa HTTP 200. Falhas inesperadas encerram 500. Isso difere da invocação direta do interpretador local, cujos erros anteriores permanecem.
