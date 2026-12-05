# Pesquisa 017 — Status dos requests

Status: pesquisa do planejamento em 2026-11-04, sujeita a revisão. Referências: [spec](./spec.md), [plano](./plan.md), [dados](./data-model.md), [contratos](./contracts/README.md), [quickstart](./quickstart.md).

## 1. Evidências locais novas

Esta inspeção foi feita para a 017; não é reprodução dos resultados de testes da 016.

| Evidência | Consequência para o desenho |
|---|---|
| [RequestStore](../../src/store/request-store.ts) tem saveFinal/get/close | Acrescentar consulta projetada e contabilidade opcional na gravação; não simular listagem por get |
| [SQLite](../../src/store/sqlite-request-store.ts) verifica o SQL normalizado de requests/trace_events | Preservar DDL e snapshot v1; extensão por tabela associada |
| [Domínio atual](../../src/domain/request-observation.ts) tem promptTokens e summaryPromptTokens, sem saída/total/custo | Uso novo exige captura; histórico insuficiente não pode ser convertido em total completo |
| [TurnModel](../../src/llm/model.ts) abre tentativa em send, observa resposta e fecha medição em finally | Reutilizar fronteira por envio para retry/fallback, sem implementar uma segunda política de execução |
| [Roteador](../../src/llm/route-model.ts) entrega payload ao AttemptObserver antes de parsear a saída estruturada | Tokens/custo podem ser projetados nessa porta sem trocar APIs LangChain |
| [Cliente](../../src/llm/openrouter-client.ts) só projeta prompt_tokens; caminho estruturado não recebe AttemptObserver | Ampliar porta de chamada estruturada e capturar erro/usage antes de validação semântica |
| [ContextMeter](../../src/context/tokens.ts) agrega grafo/tentativas e separa estimativas | Não somar de novo promptTokens com novo uso por tentativa; estimativas não são consumo |
| [Summarizer](../../src/service/history-summarizer.ts) tem progresso separado | Resumo deve compartilhar o coletor do proprietário, sem somar o progresso e o transporte |
| [SummaryCoordinator](../../src/service/summary-coordinator.ts) possui owner/shared e pode sobreviver ao consumidor | Atribuir uma vez ao owner; selagem anterior ao fim deixa cobertura incompleta |
| [HTTP](../../src/http/chat-routes.ts) sela antes de responder e pode encerrar espera por abort | Ignorar callbacks posteriores; não alterar contrato de entrega da 016 |
| [Composição](../../src/chat-application.ts) compartilha cliente auxiliar entre resumo/aprendizado | Porta de contabilidade por chamada, nunca estado global no cliente |
| [Startup](../../src/index.ts) possui o RequestStore usado pela observação | Reutilizar instância e preservar propriedade/fechamento |
| [Package](../../package.json) na raiz contém scripts; não existe necessidade de entrar em outra pasta para esses scripts | Quickstart usa a raiz que contém esse manifesto, apesar da menção histórica a 1-notas-api nas instruções |

## 2. Documentação consultada agora

Context7 foi usado com resolve-library-id antes de query-docs. IDs selecionados: /nodejs/node/v22_20_0 (linha 22 já usada nas evidências locais anteriores), /colinhacks/zod/v4.6.7 (versão declarada) e /websites/openrouter_ai (documentação oficial com maior cobertura relevante).

- [Node 22.20.0 — SQLite](https://github.com/nodejs/node/blob/v22.20.0/doc/api/sqlite.md): confirma DatabaseSync, exec e statements com bind/all. Não comprova execução desta feature nem versão instalada neste turno.
- [Zod 4.6.7 — API](https://github.com/colinhacks/zod/blob/v4.6.7/packages/docs/content/api.mdx): strictObject rejeita chaves extras; regex/transform/pipe permitem validar texto antes de converter; inteiro seguro limita valores. Duplicação precisa ser detectada enquanto a query ainda é uma lista.
- [OpenRouter — Chat Completion](https://openrouter.ai/docs/api/api-reference/chat/create-a-chat-completion): a resposta pode incluir usage com prompt_tokens, completion_tokens, total_tokens e cost. Validar componentes independentemente.
- [OpenRouter — Usage Accounting](https://openrouter.ai/docs/cookbook/administration/usage-accounting): uso vem na resposta, cost representa cobrança da conta; não é necessário adicionar parâmetros depreciados ou consultar outro endpoint. A ausência por falha continua desconhecida no projeto.
- [OpenRouter — Free Router](https://openrouter.ai/docs/guides/routing/routers/free-router): documenta a variante :free. A regra solicitada pelo usuário é aplicada por chamada e não por modelo final do request.
- [OpenRouter — suporte](https://openrouter.ai/support): créditos são denominados em USD. Usa-se cost da conta; detalhes upstream, taxas de compra e estimativa por tabela não se somam a ele.
- [SQLite — transações](https://www.sqlite.org/lang_transaction.html): uma leitura explícita mantém a mesma visão; BEGIN não aninha. O desenho reutiliza a conexão/transação da gravação em vez de abrir uma gravação separada para a extensão.
- [SQLite — datas](https://www.sqlite.org/lang_datefunc.html): os formatos aceitos e a significância de milissegundos impedem assumir ordenação textual de ISO com frações diferentes. O plano escolhe candidatos temporais com guarda e filtro numérico definitivo.

As três primeiras áreas foram pesquisadas no Context7; a consulta web direta às fontes oficiais complementou moeda, precisão temporal e consistência transacional. Não houve pesquisa de tarifas nem chamadas a modelos.

## 3. Decisões propostas

| ID | Decisão | Alternativa considerada e motivo |
|---|---|---|
| D-1 | Agregador puro, uma lista projetada por consulta | Vários GROUP BY/consultas de percentis: duplicariam regras e poderiam usar conjuntos diferentes |
| D-2 | Side table request_usage 0..1 e snapshot v1 preservado | Alterar requests/metrics_json: quebraria validação/DDL estritos e exigiria migração maior |
| D-3 | Uso por tentativa física, metadados observados antes do parse | Somar só resposta final perderia roteamento, tentativas recusadas e fallback |
| D-4 | Resumo atribuído ao proprietário; escopo aberto é incompleto | Contabilizar em shared duplicaria; reassociar após selagem alteraria histórico |
| D-5 | knownSum, total nullable e unknownRequests por componente | Um único número ocultaria ausência de dados ou descartaria o subtotal conhecido |
| D-6 | Legado conservador, sem backfill de uso | Reconstrução por modelo final/trace não prova custo nem consumo de tentativas |
| D-7 | Custo decimal em string e soma decimal com bigint | Somar binary float/arredondar por bucket pode impedir reconciliação |
| D-8 | Modelo final como bucket de request | Faturamento por modelo de tentativa exigiria outro relatório e dados por tentativa persistidos |
| D-9 | Janela por finishedAt e percentil nearest-rank | Latência de inference isolada/interpolação não satisfazem a spec atual |
| D-10 | Consulta temporal parametrizada com filtro numérico definitivo | Comparação lexical entre ISO não canônicos falha em bordas; guardas do SQL não mudam a janela pública |

O índice de expressão e as constraints da extensão precisam de prova no SQLite embarcado, conforme G-3 do plano. Isso é verificação técnica futura, não decisão humana sobre semântica.

## Implementação posterior autorizada

O comando /speckit implement autorizou executar as decisões técnicas propostas com as premissas documentadas. As [evidências](./validation.md) registram G-3, separação real de promptTokens/summaryPromptTokens, typecheck/testes e benchmark offline. A extensão usa JSON com CHECKs de campos/invariantes e validação Zod completa na leitura, preservando DDL base. structuredUsage distingue capacidade do transporte auxiliar do antigo instrumented. Nenhuma dessas provas equivale à aprovação humana formal de P-1 a P-6 ou D-1 a D-10.

As observações de terminal/testes abaixo referem-se à fase de planejamento; a implementação usou leitura/execução escalada para contornar a falha de inicialização do sandbox com autorização da ferramenta.

## 4. Pendências e limites da evidência

- P-1 a P-6 e D-1 a D-10 permanecem propostas para revisão; o comando de planejamento não responde cada premissa.
- A representação decimal normaliza o number recebido após JSON.parse; não recupera precisão já perdida pelo transporte nem promete fechamento da fatura.
- Falha/cancelamento antes de receber payload não certifica uso zero em chamadas pagas. Captura opaca também não.
- O input legado conhecido só pode compor subtotal se confirmado como agregado do grafo separado do resumo; conferir com regressões antes de habilitar esse adaptador.
- O volume de requests na janela pode ser alto; a complexidade proposta exige medição sem truncamento.
- Não há necessidade de alterar as APIs LangChain para este plano: os hooks locais existentes são o ponto de integração. Se a implementação precisar de API nova do SDK, consultar Context7 especificamente antes da alteração.
- Terminal e node_repl falharam ao iniciar pelo sandbox neste turno. Foi possível ler a skill Context7 por leitura escalada; os artefatos do repositório foram lidos/escritos por filesystem. Nenhum typecheck/teste de aplicação executado nesta fase.
- Não foram lidos arquivos .env, banco real, payloads reais de usuários ou credenciais.
