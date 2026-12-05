# Plano 020 — Modo equipe

Data: 2026-11-08. Estado: plano seguido pela implementação técnica local autorizada por /speckit.implements. Oito handoffs confirmados; team explícito, seleção automática opcional aberta. Revisões humanas formais não marcadas. Propostas e evolução histórica preservadas abaixo.

Referências: [especificação](./spec.md), [constituição](../constitution.md), [pesquisa](./research.md), [modelo de dados](./data-model.md), [contratos](./contracts/README.md), [quickstart](./quickstart.md), [tarefas](./tasks.md), [checklist](./checklists/requirements.md).

## Arquitetura

Preservar o grafo de produção como ponto único de preparação, roteamento e resposta. Acrescentar uma ramificação team que invoca um subgrafo em src/team/ por wrapper explícito de entrada/saída. O wrapper compartilha o mesmo ChatExecution, ContextMeter, observador e política de modelos do request; não chama createChatApplication nem cria outro contexto de aprovação. Preferir mapeamento explícito a acoplamento automático dos canais de estado, evitando duplicar trace ou sobrescrever autorização.

Fluxo proposto: contexto → roteador → team → supervisor → papel escolhido → supervisor → conclusão → resposta. O caminho de ferramentas permanece dentro do papel ativo; chamadas múltiplas e retornos de tools não criam um novo papel nem um Handoff. ApprovalRequired interrompe todo o fluxo e sobe intacto até ConversationChat, que já produz a resposta 202 e o cartão. Não continuar o supervisor após proposta pendente.

HTTP/CLI → ConversationChat → grafo/subgrafo → registro de ferramentas → services → stores continua sendo o fluxo operacional. Blackboard é estado efêmero; não cria Store. Observação de requests continua usando RequestStore/SQLite e terá nova versão de snapshot.

## Decisões e trade-offs

- **D-1 — Teto, condicionado a Q-1:** recomendar oito despachos supervisor → especialista, incrementados uma vez após validação e imediatamente antes de registrar Handoff e entrar no papel. Retorno ao supervisor e tools internas não incrementam esse contador. Roteador, supervisor e especialistas continuam consumindo as dez tentativas LLM globais; portanto oito despachos é um teto, não garantia de oito ciclos. Antes de qualquer envio físico verificar o orçamento global. Se o usuário escolher oito chamadas LLM, aplicar min(limite configurado, 8) ao request team e contar também supervisor, retry/fallback e eventual roteamento já consumido; se escolher oito execuções de papel, definir o que separa duas execuções antes de codificar. Não implementar a proposta como decisão aprovada.
- **D-2 — Papéis, condicionado a Q-2:** supervisor e planejador recebem lista vazia de ferramentas; resposta com tool_calls é inválida. Analista recebe allowlist fechada de leitura, aplicada também no dispatcher. Executor recebe allowlist de operações atuais com política de mutação. O prompt orienta cada papel, mas não concede capacidades.
- **D-3 — Roteamento, condicionado a Q-3:** preparar seleção explícita strategy team. Recomendar não alterar o roteamento automático inicialmente: separar catálogo de estratégias selecionáveis do enum de decisões automáticas, preservando a prioridade vigente. Habilitar team automático exigirá critério revisado e testes próprios; aceitar o enum ampliado sem essa separação mudaria comportamento silenciosamente.
- **D-4 — Estado:** Annotation.Root/StateGraph no subgrafo, seguindo a API já usada no projeto. Defaults por execução; reducers puros que validam e substituem snapshots do blackboard, sem mutação de arrays compartilhados. Execução sequencial, sem checkpointer, fan-out ou persistência de blackboard. Atualizações publicam somente a contribuição do papel ativo, nunca substituem política, contadores ou identidade.
- **D-5 — Supervisor estruturado:** interface SupervisorModel em src/team/ com decisão next/brief validada por Zod. Adaptador usa ChatOpenAI com withStructuredOutput, method jsonSchema, strict true e includeRaw true, seguindo o transporte instrumentado do roteador existente. Manter maxRetries zero no SDK; a política compartilhada de TurnModel é dona das tentativas. Não migrar SDK nem copiar o enum do roteador para esse contrato.
- **D-6 — Resiliência e medição:** ampliar ModelAdapter/ModelAdapterFactory e TurnModel com a capacidade específica de supervisor, mantendo injeções antigas compatíveis para outras rotas. Supervisor indisponível deve falhar explicitamente somente quando team for usado, sem desviar a rota. Toda tentativa passa por instrumentação de envio, usage ledger, ContextMeter, AbortSignal e classificação de erros existentes. Incluir os novos nós nos contratos de fallback. Texto do blackboard anexado como contexto derivado entra na fonte existente toolMessages, sem criar categoria nova de métricas; distinguir orientação fixa como system. Não contabilizar um mesmo envio duas vezes.
- **D-7 — Autorização:** derivar authorizeMutation somente da mensagem atual original e IDs de serviços, nunca de brief, plano ou evidências. Manter consumedMutation e seenCallIds por request inteiro, compartilhados entre visitas ao executor. Rejeitar tool proibida antes de execute; usar MUTATION_NOT_AUTHORIZED para violação de papel sem ampliar o enum de códigos de observação. Preservar guardMutation/withMutationGate e não capturar ApprovalRequired como erro de tool. O modo legado continua sujeito à autorização original, sem exigir nova aprovação por esta feature.
- **D-8 — Término:** next done encerra a coordenação e usa brief como resposta final, validada e limitada; não exige uma inferência extra. Não gerar Handoff para done, pois não há especialista despachado. Proibir alegação de operação realizada sem resultado real no blackboard. Enquanto existir orçamento, após o oitavo papel permitir apenas decisão terminal; tentativa de novo despacho falha por limite sem nono Handoff. Se o orçamento global já acabou, falhar por limite sem “chamada grátis” para concluir.
- **D-9 — Trace:** adotar type handoff e rótulo público Handoff, node supervisor, from supervisor, to analista/planejador/executor e brief público. O índice usa seq já existente, não outro contador público. Emitir pelo observador antes de entrar no papel e devolver ao grafo pai apenas deltas ainda não incorporados. Retorno ao supervisor, decisão inválida e done não emitem esse evento. O brief público usa frase fixa aprovada por papel, enquanto verdict.brief permanece privado no estado. Persistência aplica também metadata_only e ocultação; logs registram somente origem/destino. Assim o inline não expõe a instrução privada. Ver [contrato](./contracts/README.md).
- **D-10 — Persistência compatível:** criar snapshots v3 com tabelas requests_v3, trace_events_v3 e request_usage_v3. Congelar definições v1/v2 antes de ampliar enums atuais: os SQLs antigos são gerados a partir dos schemas atuais e a comparação estrita do sqlite_master hoje rejeitaria bancos anteriores se os enums mudassem. Não recriar, apagar ou reescrever tabelas antigas. Consultas GET e /status devem unir as três versões, detectar IDs duplicados entre elas e preservar usage/transação. Requests com rota team ou Handoff usam v3; as rotas anteriores preservam seus produtores v1/v2 para minimizar mudanças e manter os contratos históricos. O snapshot completo rejeita conteúdo team em versões antigas. Nenhuma tabela para blackboard.
- **D-11 — Interface:** ampliar normalização e contratos web para team, handoff, novos nós e schemaVersion 3; rótulo Handoff e campos Origem/Destino/Objetivo. Manter snapshots v1/v2 e eventos desconhecidos com fallback atual. Não criar seletor novo de estratégia nesta feature: a rota é selecionável no contrato do chat; a UI deve aceitar/exibir traces team recebidos.
- **D-12 — Limites de conteúdo:** propor brief de delegação até 1.000 caracteres e resposta done até 4.000; conclusões de papéis/plano até 2.000 cada; blackboard até 24 KiB UTF-8 e contagem de itens limitada, conforme [dados](./data-model.md). Falhar com CONTEXT_BUILD_ERROR antes do envio quando não couber no orçamento, sem truncar IDs ou apagar evidências silenciosamente. São limites técnicos propostos, sujeitos à revisão. Conteúdo público obedece também os limites mais restritos da observação.

## Arquivos afetados, na implementação futura

Caminhos de novos módulos são propostas; esta fase não cria código.

| Área | Arquivos previstos / existentes | Mudança |
| --- | --- | --- |
| Equipe | src/team/state.ts, supervisor.ts, supervisor-model.ts, roles.ts, team-graph.ts e testes | Estado, decisão estruturada, allowlists e coordenação |
| Domínio | src/domain/team.ts, chat-routing.ts, llm.ts, model-resilience.ts | Schemas puros, team, handoff e nós de inferência |
| Modelos | src/llm/model.ts; src/chat-application.ts | Adaptadores e supervisor integrado à política existente |
| Grafo | src/graph/production-GraniteSpeechProcessor.ts | Wrapper team, contexto de mutação compartilhado e composição do resultado |
| Roteador / bordas | src/service/chat-router.ts, contratos HTTP/CLI que validam strategy | Seleção explícita e separação de decisão automática, dependente de Q-3 |
| Observação | src/domain/request-observation.ts; serviços produtores/consumidores de snapshots | Projeção sanitizada, v3 e nós novos |
| SQLite | src/store/request-schema.ts, sqlite-request-store.ts, request-usage-schema.ts; schemas históricos versionados novos | Congelar v1/v2 e adicionar v3 sem reset; consultas unificadas |
| Status | src/domain/request-status.ts e consulta em RequestStore | Grupo team e versões históricas sem dupla contagem |
| Web | web/src/api/trace.ts, client.ts, contracts.ts; components/TracePanel.tsx | Aceitar v3/team e renderizar Handoff ocultável |
| Evidências | testes backend/web e documentação operacional pertinente | Regressão, fixtures e uso da rota |

Localizar durante a implementação todos os produtores de schemaVersion e enums de nós/rotas; não considerar esta tabela exaustiva por nome de arquivo.

## Estratégia de testes

Usar node:test com modelos e supervisor roteirizados, clock/fetch injetados e SQLite :memory:. Nenhum modelo pago, serviço externo ou banco de trabalho. Asserções verificam efeitos e contratos, não igualdade literal de prompts.

| Grupo | Evidência requerida | Aceites |
| --- | --- | --- |
| Supervisor | next inválido, brief vazio, tool_calls indevidos, finish e erro sem despacho | CA-2/9 |
| Papéis | Analista não escreve nem propõe; planejador não executa tool mesmo se emitir chamada; executor limitado | CA-4/5/6 |
| Blackboard | Evidências chegam ao planejador, plano não vira resultado; intercalar dois requests sem vazamento | CA-3/15 |
| Aprovação | 202 sem escrita, approve uma vez, deny/expire sem escrita, delegação não autoriza | CA-6/7/8 |
| Limites | Fronteira 8/9 após Q-1, global menor, retries físicos, timeout/cancelamento | CA-11/12 |
| Trace | Um Handoff por despacho, nenhum para rejeição/finish, ordenação e diagnóstico após falha | CA-9/13 |
| Persistência | Abrir fixture de banco anterior, preservar DDL/dados v1/v2 e salvar v3 atomicamente com usage | CA-14 |
| Status | União v1/v2/v3, team, janela temporal e ausência de duplicação de contagem | CA-1/14 |
| UI | Inline/persistido, v3, brief ocultado, fallback de modelo e snapshots antigos | CA-10/14 |
| Regressão | Rotas antigas, modo local, injeções de modelos existentes, métricas reais | CA-1/12/14 |

A fixture SQLite legada deve usar DDL estático anterior, independente dos schemas novos; gerar a fixture a partir dos mesmos schemas que se testam esconderia regressões. Testar reabertura idempotente e rollback de criação v3 com falha, sem exclusão de tabelas.

Validação futura: npm run typecheck, npm test, npm --prefix web run typecheck, npm --prefix web test e npm --prefix web run build. Smoke de UI dirigido ao Handoff com API/modelos de teste; não executar a publicação Pages.

## Riscos e mitigação

1. Oito handoffs podem ser inalcançáveis com dez chamadas globais: conservar limites, esclarecer unidade e usar fixtures sem “chamadas grátis”.
2. SDK estrutural fora de TurnModel perderia retry/usage: uma única instrumentação por tentativa, incluindo supervisor.
3. Blackboard pode ampliar contexto ou carregar prompt injection: tamanho validado, papel de dado explícito e autorização externa ao modelo.
4. Replay de mutação entre visitas do executor: controle global de call IDs e mutação consumida, além do gate existente.
5. Snapshot antigo pode bloquear a inicialização por DDL divergente: congelar SQLs históricos e testar em banco realmente anterior.
6. União incompleta pode omitir team de /status: cobrir v3 em consulta, validação web e agregação.
7. Brief pode expor conteúdo interno: projeção pública limitada e política metadata_only aplicada, inclusive no inline.
8. Mudança automática de rota sem decisão do usuário: Q-3 explícita e rota automática histórica separada.

## Dependências, progresso e próxima fase

Plano e complementos documentais concluídos para revisão, sem código. Q-4 da spec recebeu propostas D-8/D-9/D-12, sem fingir decisão aprovada. Q-1/Q-2/Q-3 continuam abertas; partes dependentes não devem ser implementadas por ausência de resposta. O comando de planejamento autoriza este documento, mas não marca revisão humana da especificação.

Ordem lógica futura: confirmar contratos pendentes → domínio e fixtures históricos → capacidade de supervisor instrumentada → equipe e limites → grafo/gate → persistência e status → web → regressão e evidências. A decomposição em tarefas pertence ao comando posterior; [tasks.md](./tasks.md) permanece marcador.

example.ts dispensado: ainda não existe API team local importável, e os contratos JSON ilustrativos e cenários do quickstart bastam nesta fase. Nenhum exemplo executável não validado é apresentado como funcional.


## Decomposição autorizada — 2026-11-08

O pedido /speckit.task substituiu o marcador de [tarefas](./tasks.md) pela decomposição numerada. A menção anterior a tasks.md como marcador descreve o estado ao produzir este plano. As propostas técnicas e Q-1/Q-2/Q-3 permanecem sem resolução automática; implementação e revisões humanas ainda não ocorreram. Congelamento histórico, contratos e dependências de ativação da rota foram explicitados nas tarefas.


## Implementação autorizada e decisões — 2026-11-08

/speckit.implements autorizou o trabalho técnico e forneceu exemplo do supervisor e prompt factual do analista. O usuário confirmou explicitamente oito handoffs na pergunta de implementação. Q-1 está resolvida; RF-14/CA-11 foram atualizados. O exemplo reforçou o analista sem soluções/propostas e o contrato next/brief com done. Usamos analista como identificador canônico; analizador no esboço é tratado como grafia inconsistente. As APIs executáveis são withStructuredOutput, invoke e describe.

A primeira versão mantém team exclusivamente explícito (strategy team via HTTP ou --strategy team na CLI), preservando o roteamento automático anterior. Essa é a delimitação de implementação enquanto não houver pedido de ampliar a seleção automática; não se atribui ao usuário uma resposta que ele não deu. O planejador permanece sem tools e o executor mantém autorização/aprovação existentes.

Diferenças concretas frente às propostas: término done em vez de finish; Handoff somente para despacho a especialista, sem evento terminal; brief público fixo por papel, separado do brief privado; plano/conclusões com até 2.000 caracteres; pendências derivadas de falhas/rejeições ou ausência de observações, sem hipóteses inventadas pelo analista. Blackboard contém objective/evidence/plan/results/pending/contributions e é efêmero.

A extração de ContextBuildError para domínio puro evita ciclo de módulos, mantendo reexport compatível. StructuredDecisionModel compartilha o transporte instrumentado entre roteador e supervisor. DDL v1/v2 foi congelado antes de ampliar schemas; somente requests team usam v3, preservando os envelopes e produtores anteriores. Nenhuma dependência foi atualizada.

O comando de implementação não foi marcado como revisão humana formal. Consultar [validação](./validation.md) para resultados reais; não houve commit, push ou deploy.
