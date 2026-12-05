# Pesquisa 020 — Modo equipe

Data: 2026-11-08. Pesquisa e decisões usadas na implementação posterior; histórico das propostas preservado. Ver validação local e registro final.

Referências: [spec](./spec.md), [plano](./plan.md), [dados](./data-model.md), [contratos](./contracts/README.md), [quickstart](./quickstart.md).

## Evidências locais

- [Grafo](../../src/graph/production-GraniteSpeechProcessor.ts): Annotation.Root, defaults por execução, trace acumulado e controle de mutação fechado sobre o request. A integração team deve compartilhar essa execução, não iniciar um grafo com autorização independente.
- [Roteador estruturado](../../src/llm/route-model.ts): já usa ChatOpenAI.withStructuredOutput com Zod, jsonSchema, strict, includeRaw, maxRetries zero e transporte medido. Reutilizar o padrão, com schema próprio next/brief.
- [TurnModel](../../src/llm/model.ts): infer centraliza tentativa primária, retry, fallback, medição e contagem no envio. Hoje o ModelAdapter possui apenas client e routeModel; supervisor exige capacidade nova e validação própria, sem passar sua saída pelo routerSchema.
- [Ferramentas](../../src/agents/tools.ts): cinco leituras e duas mutações de incidente. [Registro](../../src/agents/llm-tool-registry.ts) preserva ApprovalRequired; [gate](../../src/service/mutation-gate.ts) usa AsyncLocalStorage e mensagem original. Um wrapper que engula essa exceção quebraria o fluxo 202.
- [Schema SQLite](../../src/store/request-schema.ts): enums/JSON CHECK derivam dos schemas de domínio atuais. [Store](../../src/store/sqlite-request-store.ts) compara literalmente DDL normalizado das tabelas existentes, mantém versões 1/2 e une apenas essas versões no status. Acrescentar enums diretamente não é migração compatível.
- [Cliente web](../../web/src/api/client.ts) aceita somente schemaVersion 1/2; [trace](../../web/src/api/trace.ts) limita tipos/nós conhecidos. Ambos precisam evoluir com v3.

## Documentação consultada nesta fase

Context7: /websites/langchain_oss_javascript. Pesquisa nova sobre estado/subgrafos e metadados de saída estruturada; nome withStructuredOutput e schema Zod já haviam sido conferidos na especificação.

| Fonte primária | Evidência e uso |
| --- | --- |
| [Graph API](https://docs.langchain.com/oss/javascript/langgraph/use-graph-api) | Annotation.Root aceita defaults e reducers; conservar API já usada, sem migrar para StateSchema só porque exemplos atuais também o apresentam |
| [Subgrafos](https://docs.langchain.com/oss/javascript/langgraph/use-subgraphs) | Wrapper mapeia entradas/saídas quando estado pai e filho diferem; alternativa de canais compartilhados foi descartada para evitar acoplamento/deltas duplicados |
| [Models](https://docs.langchain.com/oss/javascript/langchain/models) | withStructuredOutput com Zod e includeRaw permite validação e acesso a usage; não substitui instrumentação de tentativas do projeto |
| [Structured output OpenRouter](https://docs.langchain.com/oss/javascript/integrations/chat/openrouter) | jsonSchema/strict dependem de capacidade do provedor; referência de comportamento, sem proposta de migrar o adaptador atual |

Versões locais declaradas: @langchain/core 1.3.2, @langchain/langgraph 1.6.0, @langchain/openai 1.8.0, Node 22. A pesquisa não executou APIs dessas versões; o padrão estrutural já existe no código, mas a extensão supervisor só será validada na implementação. Não adicionar biblioteca de supervisor ou atualizar dependências por esta feature.

## Alternativas e recomendações

1. Subgrafo com wrapper explícito em vez de aplicação independente: preserva deadline, aprovação e contabilização.
2. Saída estruturada própria em vez de texto/JSON extraído manualmente: reduz decisões ambíguas; validação local continua obrigatória.
3. Allowlists no dispatcher além das definições enviadas ao modelo: impede execução de tool alucinada ou não oferecida.
4. Estado efêmero em vez de nova memória persistente: respeita escopo por request.
5. Snapshots v3 paralelos em vez de reescrever v1/v2: preserva dados e DDL reconhecidos; exige consultas unificadas e freeze histórico real.
6. Seleção explícita como recomendação inicial: mantém decisões automáticas antigas; depende de Q-3.
7. Oito handoffs como proposta, não resolução de Q-1: limites globais continuam podendo interromper antes.

## Lacunas e histórico

- Q-1: usuário ainda não definiu a unidade do teto oito.
- Q-2: matriz de papéis ainda não confirmada explicitamente.
- Q-3: team automático ou exclusivamente explícito ainda não decidido.
- Q-4: codificação handoff, resposta finish e limites de conteúdo propostos no plano; aguardam revisão técnica.
- Nenhum token, segredo ou arquivo .env foi lido. Nenhum banco alterado, modelo chamado ou deploy realizado.


## Implementação autorizada e decisões — 2026-11-08

/speckit.implements autorizou o trabalho técnico e forneceu exemplo do supervisor e prompt factual do analista. O usuário confirmou explicitamente oito handoffs na pergunta de implementação. Q-1 está resolvida; RF-14/CA-11 foram atualizados. O exemplo reforçou o analista sem soluções/propostas e o contrato next/brief com done. Usamos analista como identificador canônico; analizador no esboço é tratado como grafia inconsistente. As APIs executáveis são withStructuredOutput, invoke e describe.

A primeira versão mantém team exclusivamente explícito (strategy team via HTTP ou --strategy team na CLI), preservando o roteamento automático anterior. Essa é a delimitação de implementação enquanto não houver pedido de ampliar a seleção automática; não se atribui ao usuário uma resposta que ele não deu. O planejador permanece sem tools e o executor mantém autorização/aprovação existentes.

Diferenças concretas frente às propostas: término done em vez de finish; Handoff somente para despacho a especialista, sem evento terminal; brief público fixo por papel, separado do brief privado; plano/conclusões com até 2.000 caracteres; pendências derivadas de falhas/rejeições ou ausência de observações, sem hipóteses inventadas pelo analista. Blackboard contém objective/evidence/plan/results/pending/contributions e é efêmero.

A extração de ContextBuildError para domínio puro evita ciclo de módulos, mantendo reexport compatível. StructuredDecisionModel compartilha o transporte instrumentado entre roteador e supervisor. DDL v1/v2 foi congelado antes de ampliar schemas; somente requests team usam v3, preservando os envelopes e produtores anteriores. Nenhuma dependência foi atualizada.

O comando de implementação não foi marcado como revisão humana formal. Consultar [validação](./validation.md) para resultados reais; não houve commit, push ou deploy.
