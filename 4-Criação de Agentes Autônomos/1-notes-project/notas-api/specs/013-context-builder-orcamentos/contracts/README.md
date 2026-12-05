# Contratos — ContextBuilder

Status: implementado e validado; as assinaturas abaixo resumem os contratos internos. Ver [evidências](../validation.md).
Referências: [plano](../plan.md), [dados](../data-model.md), [spec](../spec.md), [guia](../quickstart.md).

## Funções internas propostas

Assinaturas documentais (buildContext aceita omitir budgets para usar os defaults):

~~~ts
interface ContextBudgets {
  readonly summary: number;
  readonly history: number;
  readonly memories: number;
}

resolveContextBudgets(
  environment: ContextBudgetEnvironment,
  overrides?: Partial<ContextBudgets>,
): ContextBudgets;

buildContext(
  input: ContextInput,
  budgets: ContextBudgets,
): BuiltContext;
~~~

A resolução recebe snapshot explícito, sem valor global default dentro do builder. A composição pode capturar process.env uma vez quando não recebe environment. A resolução é separada de resolveChatConfig e não precisa ler chave/modelo.

buildContext é síncrono, puro e sem I/O. Usar função ou classe fina equivalente; a política deve existir em um único módulo. Validar limites/inputs internos antes da seleção. Sistema e atual não sofrem transforms.

ContextInput/BuiltContext são definidos em [dados](../data-model.md). Não dependem do contrato de serviço para evitar ciclo. Função compartilhada de custo em tokens mede a mensagem final, usada tanto pelo builder como pelo ContextMeter.

## Contrato da estratégia

StrategyInput passa a exigir preparedContext, além da atual original e campos selecionados. ChatStrategy.run mantém opções de cancelamento e resultado existente. Não aceitar união de entrada antiga/nova que permita reconstrução sem teto.

Chamador oficial é ConversationChat; chamadas diretas de testes/exemplos preparam entrada explicitamente. Estratégias injetadas recebem o mesmo contrato; sua eventual chamada externa deve usar preparedContext.messages. A aplicação não consegue controlar um plugin arbitrário que deliberadamente ignore o contrato, mas não oferece caminho oficial para fazê-lo.

composeMessages/composeSourcedMessages são substituídos, com todos os consumidores migrados. Não manter concatenação duplicada em helpers legados. Sistema vem da preparação; LLM não o acrescenta novamente.

Local usa input.message e mantém métricas de consumo zero. Mesmo local recebe contexto preparado para inspeção/contagens.

## Rodadas com ferramentas

Para cada chamada do modelo:
- request.messages = mensagens da base preparada + trilha completa acumulada.
- request.tools = definições atuais, sem poda por estes limites.
- Registrar entrada efetiva no ContextMeter antes do envio, como no fluxo existente.
- Acrescentar assistant com tool calls e cada tool result na ordem/IDs corretos, fonte toolMessages.
- Não reenviar a atual como mensagem nova nem reconstruir/podar trilha a cada rodada.

Base é imutável. Limites são verificados por fonte da base em cada chamada, independentemente da soma acumulada do turno.

## HTTP e CLI

POST /chat mantém entrada atual: message, userId e conversationId opcional. Sem campos novos que controlem sistema/contexto diretamente.

Resposta mantém conversationId/answer/trace e métricas existentes. metrics acrescenta:

~~~json
{
  "contextPruning": {
    "summaryLinesDropped": 1,
    "historyMessagesDropped": 4,
    "memoriesDropped": 2
  }
}
~~~

Exemplo parcial e ilustrativo, não um resultado já medido. historyMessages/recalledMemories refletem selecionados, não candidatos. ConversationChat define esses valores após mesclar resultado, sem confiar em métricas fornecidas pela estratégia.

CLI continua exibindo JSON sanitizado pelo formatador, agora incluindo o objeto validado. Contadores sem corte são zero. Não imprimir conteúdo descartado, fatos, resumo, embeddings ou configuração privada.

## Erros

| Situação | Contrato |
| --- | --- |
| Variável/override de orçamento inválido | ChatConfigurationError, nome do campo/variável; startup falha antes dos recursos |
| Requisição externa inválida | Validação e erro HTTP/CLI existentes, sem chamada/append |
| Contexto interno inválido | ContextBuildError com código estável CONTEXT_BUILD_ERROR; HTTP 500 e mensagem genérica |
| Seção válida não cabe | Sucesso com omissão/cortes, nunca erro de modelo ou fallback de configuração |
| Provedor excede janela apesar dos tetos | Erro LLM sanitizado existente; sistema/atual não truncados |
| Cancelamento/timeout/storage | Contratos existentes preservados |

Não incluir valor de ambiente, conteúdo do contexto ou detalhes de validação privada no erro público. Falha do builder ocorre antes da estratégia e de append/aprendizado do turno. Nenhuma nova rota ou evento persistente é requerido.

## Compatibilidade e workflows auxiliares

Entrada HTTP permanece compatível; saída tem acréscimo de métrica. Mudança de contagens é intencional: passam a representar seleção. Contrato TypeScript de estratégias é interno e exige migração de consumidores.

Reflexão, resumo, autorização de mutação, recall/dedup e persistência não adotam o contexto podado como entrada original. Feature 012 mantém orçamento/gatilho próprios e evento summarize. O novo diagnóstico não emite summarize nem chama LLM extra.
