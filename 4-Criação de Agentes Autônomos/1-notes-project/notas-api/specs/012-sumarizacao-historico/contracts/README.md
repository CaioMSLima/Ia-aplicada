# Contratos — Sumarização

Status: implementados; revisão humana pendente.
Referências: [spec](../spec.md), [plano](../plan.md), [dados](../data-model.md), [guia](../quickstart.md).

## Interfaces internas propostas

~~~ts
interface SummaryResult {
  summary: string;
  calls: number;
  promptTokens: number | null;
}
interface HistorySummarizer {
  summarize(input: {
    previousSummary: string | null;
    messages: readonly StoredMessage[];
  }, options: { signal: AbortSignal }): Promise<SummaryResult>;
}
interface SummarySnapshot {
  conversationId: string;
  summary: ConversationSummary | null;
  recent: readonly StoredMessage[];
  eligible: readonly StoredMessage[];
  eligibleCount: number;
  complete: boolean;
}
~~~

ConversationStore acrescenta summarySnapshot(conversationId) e commitSummary(snapshot, text, options), além de leitura do estado corrente. commitSummary é síncrono, retorna committed/current e valida sinal/versão/intervalo dentro da transação. Todos os mocks anteriores devem ser adaptados, sem fallback silencioso para leitura de banco pessoal.

SummaryCoordinator prepara contexto por conversa, supervisiona trabalho compartilhado e devolve texto/cache, métricas e evento do proprietário quando houver. Não executa estratégia, ferramentas ou append de mensagens.

HistorySummarizer controla blocos e limite de quatro chamadas. Uma falha pode carregar internamente contagens/usage já observados, sem payload, permitindo registrar custo de tentativas falhas. Não publicar cause bruta.

## Cliente estruturado compatível

~~~ts
interface StructuredDetailedReply {
  value: unknown;
  usage: { promptTokens: number | null };
}
// Proposta adicional ao método existente:
completeStructuredDetailed?(
  request: StructuredModelRequest & { maxOutputTokens?: number },
  options: { signal: AbortSignal }
): Promise<StructuredDetailedReply>;
~~~

completeStructured existente mantém Promise<unknown>. Reutilizar transporte, preservar validação stop/sem tools, e deixar ausências de usage como null. maxOutputTokens não deve ser aplicado globalmente ao refletor por acidente.

Saída de resumo: JSON estrito {summary:string}, sem campos extras. Meta/teto textual 150 tokens estimados; transporte max_tokens 512. O modelo não fornece cursor/revisão.

## Chat/trace/métricas

StrategyInput acrescenta conversationSummary?: string|null. O resumo entra como mensagem user rotulada e fonte summary antes de history. Mensagem atual, papéis e autorização ficam separados.

TraceEvent acrescenta:

~~~ts
{
  type: "summarize";
  conversationId: string;
  revision: number;
  throughSeq: number;
  messageCount: number;
  estimatedSummaryTokens: number;
}
~~~

Não é action/tool; não tem callId nem texto bruto. Evento interno onSummaryEvent recebe esse objeto pós-commit, independente de resposta posterior. Só o proprietário o inclui no trace de resposta; seguidores não duplicam.

Resposta preserva contrato atual. Metrics acrescenta:
- summaryCalls: inteiro >=0, máximo 4 por atualização.
- summaryPromptTokens: inteiro >=0|null.
- summaryStatus: disabled|not_due|updated|shared|cooldown|failed|conflict.
- contextBreakdown.summary: inteiro estimado >=0 incluso em total.

promptTokens e llmCalls atuais continuam medindo apenas a estratégia de resposta. Fakes sem usage não viram contagens falsas. No modo local não há usage de LLM sem sumarizador injetado/habilitado.

## Configuração e erros

summaryOptions.enabled > SUMMARIZATION_ENABLED > padrão por modo. Variável aceita apenas 0/1. Default LLM habilitado; local desabilitado. Estratégia e coordenador injetados preservam precedência e dispensam credenciais conforme a composição atual.

Erros internos de manutenção: SUMMARY_PROVIDER_ERROR, SUMMARY_INVALID_RESULT, SUMMARY_INPUT_TOO_LARGE, SUMMARY_STORAGE_ERROR, SUMMARY_CAPACITY. Diagnósticos só contêm código/contagens/identificadores técnicos necessários; nunca conteúdo.

Geração inválida/provedor/limite de entrada → fallback e cooldown. Corrupção/leitura de Store sem estado confiável → ConversationStorageError 500. Timeout do turno → CHAT_TIMEOUT 504 existente. Cancelamento por desconexão não envia resposta a socket fechado. Não criar endpoint de resumo.

## Fechamento e garantias

close do coordenador interrompe novos trabalhos, cancela/drena os próprios antes da Store; não aguardar infinitamente um modelo que ignore abort. Usar espera cancelável e consumir resolução/rejeição tardia.

CAS evita sobrescrita entre conexões, não cobrança externa duplicada. Callbacks são observabilidade em memória, sem garantia durável após crash. Memória semântica e aprendizado continuam independentes.
