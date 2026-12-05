# Contratos — Memória semântica

Status: implementados em 2026-10-27; revisão humana pendente.
Referências: [spec](../spec.md), [plano](../plan.md), [modelo](../data-model.md), [guia](../quickstart.md).

## API de memória

~~~ts
interface MemoryOptions { signal?: AbortSignal }
interface Embedder {
  readonly fingerprint: string;
  embed(text: string, options?: MemoryOptions): Promise<Float32Array>;
}
interface RecalledMemory { id: string; fact: string; score: number }
interface RememberResult { id: string; stored: boolean }
interface MemoryStore {
  remember(userId: string, fact: string, options?: MemoryOptions): Promise<RememberResult>;
  recall(userId: string, query: string, options?: MemoryOptions): Promise<RecalledMemory[]>;
  forget(userId: string, id: string, options?: MemoryOptions): Promise<boolean>;
  close(): void;
}
~~~

SqliteMemoryStore em src/memory-store.ts recebe caminho/DatabaseSync, Embedder e opções de now/id para testes. Caminho padrão segue OPSPILOT_DB. Conexão injetada não é fechada pela Store; Store injetada na aplicação pertence ao chamador. close próprio é idempotente; resultados depois de close/abort não podem escrever.

remember/recall não aceitam alteração de thresholds nem top-k pela borda. O retorno de recall está sempre limitado a três. forget não lança not-found: id alheio ou ausente retorna false. Entrada inválida continua gerando ValidationError.

A composição expõe memories para uso programático do serviço. Nenhum POST/GET/DELETE de gestão será acrescentado nesta feature; consumidores que precisem registrar fatos devem usar essa API programática até novo escopo.

## Chat e compatibilidade

Novo corpo de POST /chat:

~~~json
{
  "userId": "caio",
  "message": "qual é minha preferência?",
  "conversationId": "<UUID retornado antes, opcional>"
}
~~~

message e conversationId mantêm regras existentes; userId é obrigatório. Atualizar todos os exemplos/consumidores antigos. Não usar caio como default de produção nem deduzir identidade do nome em message.

StrategyInput acrescenta campo recalledMemories: readonly RecalledMemory[]. O serviço deve sempre fornecê-lo, mesmo []. Fakes e testes diretos da estratégia precisam ser atualizados. A entrada da política de mutação não muda: só message original.

A resposta preserva answer/action/data/mode/trace/conversationId/metrics e acrescenta metrics.recalledMemories. Exemplo de métricas:

~~~json
{
  "historyMessages": 2,
  "recalledMemories": 3,
  "llmCalls": 1,
  "toolCalls": 0,
  "latencyMs": 120
}
~~~

Não devolver fatos/embedding automaticamente no JSON. Em local, recalledMemories mede o campo recebido, não compreensão semântica do interpretador.

## Erros implementados

| Condição | Tradução HTTP |
| --- | --- |
| userId/fact/query/id inválido ou tokens acima do limite | 400 VALIDATION_ERROR |
| Modelo local/carga/inferência/vetor do embedder inválido | 503 EMBEDDING_UNAVAILABLE |
| SQL, Store fechada, BLOB corrompido ou fingerprint incompatível | 500 MEMORY_STORAGE_ERROR |
| Prazo total do turno, incluindo recall | 504 CHAT_TIMEOUT existente |
| Conversa inexistente | 404 CONVERSATION_NOT_FOUND existente |
| Outras falhas LLM/limites | Preservar feature 008 |

Usar classes EmbeddingUnavailableError e MemoryStorageError no domínio; guardar cause somente internamente. Mensagens não devem conter fato/query/caminho/stack. Não retornar [] ou continuar sem fatos se houver falha real.

## Cancelamento e ownership

Orçamento externo de 180 s cobre recall e geração; combinar sinal de timeout preservando o erro tipado em vez de convertê-lo a cancelamento genérico. Memória usa espera cancelável para que resultado tardio não execute estratégia, remember/append ou novas ferramentas.

O loader singleton compartilha inicialização sem vinculá-la ao cancelamento de um único consumidor. A Store não possui o pipeline global e não o destrói ao fechar sua conexão. Limpar timers/listeners do turno mesmo se o modelo nativo ignorar o sinal.

## Gestão e limite de identidade

remember/forget operam apenas sob userId fornecido, sem autenticação nova. Reusar conversationId de outro usuário não é protegido por este contrato; não afirmar controle de acesso implementado. Forget não remove fatos já presentes em histórico, contexto anterior ou backup.
