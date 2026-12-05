# Contratos — Conversa persistente

Status: implementado após /speckit.implement em 2026-10-26.
Referências: [spec](../spec.md), [plano](../plan.md), [modelo](../data-model.md), [guia](../quickstart.md).

## Contrato entregue e decisão do usuário

A referência anexada ao pedido de implementação definiu strategy.run({ message, history }) e metrics.historyMessages. Ela substitui a proposta original ChatResponder.respond(context) e a métrica no topo do JSON. As decisões anteriores permanecem registradas na [pesquisa](../research.md).

As interfaces reais estão em [chat-contracts.ts](../../../src/service/chat-contracts.ts), [conversation-store.ts](../../../src/store/conversation-store.ts) e [conversation.ts](../../../src/domain/conversation.ts).

~~~ts
interface StrategyInput {
  readonly message: string;
  readonly history: readonly ContextMessage[];
}
interface StrategyResult {
  answer: string;
  action: string | null;
  data: unknown;
  mode: "local";
  metrics?: Record<string, unknown>;
}
interface ChatStrategy {
  run(input: StrategyInput): StrategyResult | Promise<StrategyResult>;
}
interface ConversationStore {
  create(): Conversation;
  append(conversationId: string, messages: TurnMessages): void;
  lastMessages(conversationId: string, limit: number): StoredMessage[];
  close(): void;
}
~~~

create devolve { id, createdAt }. TurnMessages é uma tupla user/assistant, nessa ordem. append confirma ambos os registros ou nenhum. lastMessages exige conversa existente, limite inteiro seguro positivo e devolve cópias em ordem cronológica. Conversa vazia retorna []; inexistente lança ConversationNotFoundError.

ConversationChat.runChat e respond recebem unknown, validam a entrada e devolvem Promise com StrategyResult acrescido de conversationId e metrics.historyMessages obrigatório. O spread preserva métricas da estratégia, mas historyMessages é sempre calculado pelo serviço. Não existe alias no topo do JSON.

A estratégia recebe histórico anterior com até 12 mensagens. composeMessages(input) cria cópias do histórico seguidas de user atual exatamente uma vez para estratégias que compõem prompt. Não há instruções de sistema no modo atual. LocalChatResponder executa apenas input.message.

Resultado mínimo é validado antes de append: answer não vazio, action string/null, mode local, data presente (null permitido). Resposta inválida é falha interna e não grava o par.

## Composição e recursos

createChatApplication(tools, options) recebe path?, conversationStore? e strategy?; retorna chat e close. Sem Store cria SqliteConversationStore(path), de propriedade da composição. Store injetada não provoca abertura de SQLite e não é fechada pela composição.

SqliteConversationStore(source, options?) aceita caminho ou DatabaseSync externo; opções now/id permitem testes determinísticos. Conexão externa permanece sob responsabilidade do chamador, inclusive após falha de inicialização. Inicialização habilita foreign keys e cria esquema. O chamador deve fornecer conexão fora de transação; a Store administra suas transações curtas.

startApplication(port, options) preserva opsPath e acrescenta conversationStore/strategy. Resolve caminho uma vez para ambas as composições: opsPath → OPSPILOT_DB → ./data/opspilot.db. Com :memory: são conexões separadas de operações/conversas, e a mesma instância de conversa atende todos os turnos. Falha de startup e fechamento do servidor liberam recursos próprios.

## HTTP

POST /chat mantém regras de método, query string, JSON, Content-Type e tamanho.

Primeiro pedido:

~~~json
{ "message": "liste alertas" }
~~~

Continuação: enviar message e conversationId retornado anteriormente. A ausência de ID cria nova conversa; null não equivale a ausência.

Formato de sucesso HTTP 200, com UUID ilustrativo:

~~~json
{
  "answer": "Resposta do modo local",
  "action": null,
  "data": null,
  "mode": "local",
  "conversationId": "123e4567-e89b-42d3-a456-426614174000",
  "metrics": { "historyMessages": 2 }
}
~~~

answer/action/data refletem a operação atual. historyMessages conta somente mensagens anteriores fornecidas à estratégia, nunca a mensagem atual ou a resposta gerada.

| Condição | Status | Código |
| --- | --- | --- |
| Corpo/message/conversationId inválido ou chave extra | 400 | VALIDATION_ERROR |
| UUID de conversa inexistente | 404 | CONVERSATION_NOT_FOUND |
| Falha SQLite de conversa | 500 | CONVERSATION_STORAGE_ERROR |
| Falha/resultado inválido da estratégia | 500 | INTERNAL_ERROR |
| Erro operacional da ferramenta | atual | Código/status atual |
| Método/query/body/Content-Type inválidos | atual | Tradução atual |

Erros preservam envelope { error: { code, message, details? } }, sem exigir conversationId ou métricas. ConversationStorageError mantém cause apenas para diagnóstico interno; HTTP não expõe SQL, conteúdo da conversa ou caminho do banco.

## Atomicidade e limites

Ao contrário das duas chamadas independentes de append da referência, o serviço grava o par depois do sucesso da estratégia, numa única transação. Isso atende RF-10: erro de geração ou falha no segundo INSERT não deixa user solto. Uma nova conversa pode permanecer vazia.

A atomicidade cobre somente messages. Efeitos já executados por ferramentas não são revertidos se o armazenamento posterior falhar. Turnos simultâneos na mesma conversa e retries idempotentes não têm garantia nesta feature. Não há novos endpoints nem cliente real de LLM.
