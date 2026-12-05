# Plano 017 — GET /status sobre requests

Status: planejamento preparado em 2026-11-04 e implementação técnica posteriormente autorizada por /speckit implement. Ver [evidências](./validation.md). O pedido posterior `/speckit planing` foi interpretado como autorização para elaborar este plano da feature 017. Não marca aprovação formal da especificação, das premissas ou deste plano; não autoriza implementação. O pedido posterior /speckit task produziu 31 tarefas para revisão, sem iniciar execução técnica naquela fase. O comando posterior de implementação autoriza a execução das tarefas técnicas, sem concluir revisões formais.

Referências: [spec](./spec.md), [constituição](../constitution.md), [pesquisa e decisões](./research.md), [modelo de dados](./data-model.md), [contratos](./contracts/README.md), [execução e validação](./quickstart.md), [tarefas para revisão](./tasks.md), [checklist](./checklists/requirements.md).

## 1. Objetivo e limites

Expor GET /status?since=24 com resumo e grupos por estratégia/modelo final: contagens, tokens, custo USD e p50/p95. O resumo considera snapshots finais confirmados pelo instante finishedAt. Somente a coleta futura de contabilidade muda; políticas de estratégia/retry/fallback, entrega HTTP, trace e resposta de chat da 016 permanecem com seus contratos atuais.

P-1 a P-6 da spec continuam propostas: 1–720 horas, padrão 24, rota do agente, modelo final, janela inclusiva e uso reportado com cobertura. O agrupamento por modelo final atribui ao bucket o atendimento inteiro; não promete custo por modelo de cada tentativa.

## 2. Arquitetura

Fluxo de consulta: HTTP → RequestStatusService → RequestStore.listStatusRows → projeções de um mesmo snapshot de leitura → agregador puro de domínio → resposta validada.

Fluxo de coleta: transportes de inferência/resumo → porta de contabilidade do atendimento → acumulador por request → selagem → RequestStore.saveFinal(snapshot, usage) → commit único com requests, trace_events e request_usage.

- **HTTP:** validar método e multiplicidade/chaves de query antes de criar objeto; validar sintaxe/range com Zod; traduzir erro para o envelope existente. Rota exata /status; /status/ permanece uma rota distinta.
- **Service:** capturar o relógio UTC uma vez, calcular a janela, consultar Store uma vez e chamar o domínio. Não acessar SQL nem chamar chat/modelos.
- **Domínio:** schemas, soma com cobertura, soma decimal monetária e percentis nearest-rank. Sem I/O, relógio global ou dependência de HTTP/SDK.
- **Store:** filtrar janela e devolver somente outcome, duração, dimensões, contabilidade e subtotais legados necessários. Não carregar traces/conteúdo nem chamar get(id) em um loop.
- **Composição:** criar RequestStatusService com o mesmo RequestStore já possuído pelo startup; não abrir outro banco por consulta nem fechar recursos injetados. Acrescentar dependência opcional ao final de createTaskServer, preservando os quatro argumentos atuais; startup completo a fornece. Servidor de tarefas isolado sem status configurado mantém 404 para /status.

## 3. Mudanças propostas por área

Os caminhos abaixo são alvos futuros relativos à raiz; os nomes novos são propostas, não arquivos já implementados.

| Área | Arquivos | Entrega proposta |
|---|---|---|
| Domínio | src/domain/request-status.ts (novo), src/domain/request-usage.ts (novo) | Query/resultado/projeções, cobertura, valores decimais, agregação e erros próprios do status |
| Porta/acumulador | src/service/turn-observation.ts, src/service/request-observation.ts; src/service/request-usage-ledger.ts (novo) | Escopos, tentativas e selagem da contabilidade separada das métricas existentes |
| Serviço | src/service/request-status.ts (novo) | Relógio injetável, janela e consulta única |
| Persistência | src/store/request-store.ts, src/store/sqlite-request-store.ts, src/store/in-memory-request-store.ts; src/store/request-usage-schema.ts (novo) | Consulta projetada, side table, atomicidade/idempotência e mock equivalente |
| Captura principal | src/llm/model.ts, src/llm/model-client.ts, src/llm/openrouter-client.ts, src/llm/route-model.ts | Uso por tentativa física, incluindo metadados válidos antes de falha de parsing |
| Captura auxiliar | src/service/history-summarizer.ts, src/service/summary-coordinator.ts | Uso estruturado por envio, propriedade do resumo compartilhado, erro/abort |
| Integração de ciclo de vida | src/service/conversation-chat.ts, src/service/chat-contracts.ts, src/service/chat-execution.ts, src/http/chat-routes.ts; grafo/adapter local quando necessário | Declarar cobertura dos caminhos suportados e ausência certificada de envio; proteger callbacks tardios |
| HTTP/composição | src/http/status-routes.ts (novo), src/http/server.ts, src/http/errors.ts, src/index.ts, src/chat-application.ts | GET e injeção; propagação explícita da porta por chamada |
| Testes/documentação | testes junto às áreas; README da raiz na implementação; artefatos desta feature | Cenários da matriz, comandos e evidências reais |

Não alterar a forma dos snapshots v1 ou os DDL de requests/trace_events. O Store atual compara o SQL dessas duas tabelas: adicionar campos nelas quebraria a reabertura sem uma migração maior. Usar tabela associada independente evita esse problema. Não renomear o arquivo do grafo como parte desta feature.

## 4. Coleta e atribuição

### Tentativa física como origem única

Cada envio real ganha um identificador efêmero no acumulador do request. Iniciar quando o transporte declara send, depois de validações/budgets e antes do fetch; fechar com os campos de usage observados, mesmo se a saída do modelo for recusada. A validação de cada contador, custo e identidade é independente. Não utilizar texto de resposta nem contabilizar tanto o callback quanto o retorno do mesmo envio.

TurnModel é a origem principal para as tentativas do grafo e para roteamento. Seus observadores já recebem payload antes do parse semântico; ampliar essa projeção para completion_tokens, total_tokens e cost. O uso de retorno do adapter é apenas fallback quando não houve metadado de transporte, sem somar duas fontes. Um adapter opaco deve produzir cobertura incompleta, não zero.

Para resumo, ampliar as opções de completeStructuredDetailed/completeStructured e HistorySummarizer para uma porta de tentativa por chamada, sem observador global no cliente compartilhado. Consumir usage antes de validar o texto estruturado e também em corpo de erro parseável. Não fazer fetch adicional, alterar retry ou inferir consumo de resposta que não chegou.

### Escopos e cancelamento

- Cada caminho oficial declara seu escopo de coleta antes de poder iniciar trabalho externo. Escopos fecham em finally; o acumulador conhece envios pendentes e a completude da instrumentação.
- Erro HTTP anterior à chamada de chat certifica zero chamadas. Local só certifica zero se também não houve resumo externo. mode=local ou modelUsed :free, isoladamente, não certificam o atendimento inteiro.
- Custom handler/adapter não instrumentado deixa escopo incompleto. Não eliminar suporte existente nem presumir que código injetado sem dados é gratuito.
- Na selagem, tentativa pendente mantém tokens desconhecidos; custo pode ser zero se a política :free dessa tentativa estiver certificada. Escopo ainda aberto torna a cobertura de todos os componentes incompleta, pois pode haver envios futuros.
- Preservar contribuições recebidas antes da selagem mesmo em cancelamento/falha; depois dela, rejeitar atualizações logicamente e ignorar callbacks tardios. Não reabrir snapshot, aguardar indefinidamente ou refazer inferência para obter usage.

### Resumo compartilhado

O SummaryCoordinator já distingue owner de shared. Atribuir envios somente ao request proprietário que criou o Entry; consumidores shared não recebem a mesma contabilidade. O owner mantém o escopo até acabar a operação; se seu request selar enquanto o resumo segue para outros consumidores, persistir prefixo conhecido e cobertura incompleta. Não reassociar a chamada a outro request depois, nem retroeditar observação final. Resumos autônomos sem request proprietário e aprendizado em background continuam fora deste relatório.

### Política de custo

Usar somente usage.cost do OpenRouter, normalizado para USD, ou a política explícita :free/ausência certificada de chamada. Não usar cost_details, preço por token, fee de compra de créditos ou GET /generation. Aplicar a gratuidade por envio configurado explicitamente para uma variante :free; identidade efetiva validada terminada em :free também pode certificar essa variante quando não há contradição. Metadados conflitantes impedem gratuidade inferida de identidade, permanecendo custo reportado válido ou desconhecido. A regra para ID configurado :free continua zero conforme RF-8; testar esse override separadamente e não propagá-lo a outras tentativas.

## 5. Persistência, leitura e compatibilidade

- request_usage tem relação 0..1 por request_id. Guardar somente agregado contábil v1, contagens de desconhecidos e completude de escopo, sem payload/modelos por tentativa.
- Criar tabela/índice idempotentes com constraints próprias; verificar schema da extensão sem relaxar a verificação da 016 nem alterar PRAGMA user_version compartilhado.
- Salvar snapshot e contabilidade na mesma transação BEGIN IMMEDIATE. Se qualquer insert falhar, rollback do agregado inteiro. Falha não reproduz chat/ferramenta.
- Regravação é no-op apenas se snapshot e contabilidade coincidirem; divergência é erro. Não anexar contabilidade retroativamente a request legado como efeito de get/list/save repetido.
- get(id) mantém exatamente o contrato antigo. Chamadas antigas a saveFinal(snapshot) continuam possíveis, sem side table, e são interpretadas como legado; a composição oficial nova sempre fornece a contabilidade.
- listStatusRows usa BEGIN DEFERRED e um SELECT com LEFT JOIN por chave única, prepared statement e parâmetros vinculados. Extrair dimensões/métricas por whitelist e validar a projeção. Uma única lista alimenta global e ambos os agrupamentos, sem leituras independentes por grupo.
- Comparar instantes, não textos ISO com precisões diferentes. Selecionar candidatos por julianday(finished_at) com guarda de um segundo nos extremos e parâmetros ISO canônicos; aplicar o corte inclusivo definitivo com Date.parse em milissegundos no Store. A guarda evita que arredondamento de frações pelo SQLite descarte a borda; o filtro definitivo exclui todos os candidatos extras.
- Índice de expressão candidato em julianday(finished_at), sem modificar o DDL base. Confirmar a expressão/uso e as bordas no SQLite embarcado de Node 22 antes de fixar o DDL; sem suporte, usar consulta completa projetada com filtro numérico, explicitando o custo, nunca comparação textual incorreta ou truncamento.
- Não fazer backfill de uso. Adaptar registros sem side table conservadoramente, conforme o modelo de dados, preservando subtotais históricos conhecidos e sinalizando ausência de cobertura.
- A reabertura de banco da 016 deve criar somente a extensão; testes usam arquivo temporário, nunca o banco real do usuário.

## 6. Agregação e contratos

Os [contratos](./contracts/README.md) são a referência única para nomes e JSON. O [modelo](./data-model.md) define invariantes.

1. Capturar generatedAt; janela [from, to] inclusiva de sinceHours horas exatas, sem dependência de horário de verão.
2. Incrementar total/succeeded/error/cancelled por request.
3. Acumular valores conhecidos e unknownRequests independentes para prompt, completion, total de tokens e custo.
4. Agrupar separadamente pela estratégia e pelo modelo final já persistidos; preservar chave null e ordenar por comparação ordinal, null por último.
5. Coletar durationMs em cada bucket e no global; ordenar e aplicar nearest-rank. Não somar nem tirar média de percentis.
6. Validar a resposta; corrupção ou overflow de contadores gera erro sanitizado, nunca resposta parcial silenciosa.

Custos são strings decimais canônicas; somar com representação decimal baseada em bigint, sem arredondar por tentativa/request/grupo. Tokens/contagens são inteiros seguros; uma soma que extrapole Number.MAX_SAFE_INTEGER falha explicitamente. O custo reflete a precisão recebida do JSON numérico do provedor, sem pretensão de conciliar a fatura.

## 7. Estratégia de testes e matriz de aceite

| Aceite | Verificação planejada |
|---|---|
| CA-1 | HTTP/schema: omissão/24, 1/720, 0/721, vazio, sinal, espaço, fração, expoente, desconhecido, duplicado e métodos/Allow |
| CA-2 | Relógio fixo; bordas inclusivas e ±1 ms; ISO equivalente com frações diferentes; candidatos extras; início anterior; futuro; nenhum registro em execução |
| CA-3 | 3 sucessos + 2 erros + 1 cancelado; 4xx/5xx; erro de ferramenta recuperado e retry/fallback sem duplicar request |
| CA-4 | nearest-rank de 10/20/30/40/100; um/zero; empates e casos em que interpolação daria outro valor |
| CA-5 | Campos de usage independentes; parcial/ausente/inválido; legado; resumo+grafo; payload inválido com uso válido; callbacks duplicados e overflow |
| CA-6 | Todos :free, sem envio, sem usage, pago, pago→free, free→pago, identidade contraditória; local com resumo pago; custo decimal 0.1+0.2 |
| CA-7 | Rotas/modelos mistos, null nas falhas, sanitização, ordem estável, reconciliação global e percentis próprios |
| CA-8 | Banco/janela vazios, zeros completos, arrays vazios e p50/p95 null |
| CA-9 | GET repetido sem writes/modelos; Store fechado/ocupado/corrompido; erro sanitizado; filtros sem SQL concatenado |
| CA-10 | Banco legado/reabertura, mesmo get(id), side table em commit/rollback, idempotência, fakes e composição/shutdown; suíte/typecheck |

Acrescentar testes de corrida com barreiras controladas: owner aborta com resumo shared ativo; callbacks de usage antes/depois de seal; operação que ignora AbortSignal; dois requests concorrentes usando o mesmo cliente; falha de persistência após efeito de ferramenta sem replay.

Usar node:test/tsx e SQLite :memory:; reabertura em arquivo temporário. Não usar sleeps reais longos, LLM/rede/credenciais reais nem .env. O plano não fornece resultados de execução desses testes.

## 8. Decisões, trade-offs e riscos

- **Side table:** preserva v1/GET e evita rebuild; exige atomicidade e idempotência conjunta.
- **Coleta por envio:** resolve retry/fallback/erros com uso reportado; exige atravessar também o caminho estruturado de resumo, hoje separado.
- **Cobertura conservadora:** evita zeros falsos; dados antigos e owner selado cedo podem permanecer incompletos para sempre.
- **Agregação exata em domínio:** uma implementação compartilhada entre mocks/SQLite; memória O(n) e ordenação O(n log n). Janela temporal não limita número de requests. Medir carga antes de publicar; não omitir linhas ou aproximar percentis sem rever a spec.
- **DatabaseSync:** leitura e ordenação podem bloquear o event loop; este é um relatório local. Se volume exigir worker/pré-agregado, tratar como evolução explícita, sem incluir nova dependência agora.
- **Agrupamento pelo modelo final:** reconcilia buckets por request, mas não atribui custo ao modelo que realmente gerou cada parcela. Isso deve aparecer no contrato.
- **Dados adversos:** validação independente impede um custo inválido de apagar tokens válidos. Valores inválidos no transporte viram desconhecidos; corrupção persistida vira erro, não janela vazia.
- **Moeda:** a documentação descreve cost em créditos denominados em USD; não somar detalhes adicionais nem custo de aquisição de créditos.
- **Precisão temporal:** preparar teste de paridade entre Store em memória/SQLite para frações e limites, antes de confirmar índice e consulta final.

## 9. Gates e dependências

- G-1: revisar P-1 a P-6 e política conservadora de cobertura legada; o comando atual autoriza preparar o plano, não registra resposta individual às premissas.
- G-2: revisar este plano/complementos, sobretudo extensão de coleta, modelo final, representação monetária e fronteira de selagem/resumo compartilhado.
- G-3 técnico, futuro: provar transação/LEFT JOIN/índice de expressão e bordas no Node 22 efetivamente usado; validar constraints e rollback da side table.
- G-4: 31 [tarefas](./tasks.md) foram definidas por pedido posterior /speckit task, com dependências e testes. Revisão humana das tarefas e passagem explícita para implementação continuam pendentes; T017-01 registra os gates H-1/H-2/H-3, sem concluí-los automaticamente.
- Não tratar a implementação existente da 016 como evidência de que os novos cenários passaram. Não modificar as políticas pendentes daquela feature por consequência desta.

## Ajustes concretizados na implementação

- A extensão física usa request_id + usage_json estrito, em vez de colunas contábeis separadas. CHECKs derivados do schema estático validam campos/tipos/limites e invariantes; a leitura aplica schema Zod completo, incluindo decimal canônico. DDL de requests/trace_events permanece idêntico.
- Porta: TurnObservation.usage opcional expõe trust/incomplete/scope/attempt. Cada tentativa tem response/fallback/close; seal congela o agregado no ledger por request. Handles não são expostos pela API nem persistidos.
- AccountsUsage certifica os caminhos oficiais de estratégia/resumo; structuredUsage é uma capacidade separada do cliente para o transporte estruturado, impedindo que o flag antigo instrumented certifique uma API que não observava contabilidade.
- saveFinal recebe uso opcional e listStatusRows materializa uma única projeção com LEFT JOIN. Índice julianday comprovado no SQLite 3.50.4 do Node 22.20.0, mantendo a guarda temporal/filtro numérico do plano.
- Gates técnicos, resultados de testes, benchmark e limitações são documentados nas evidências; G-1/G-2/revisões formais não foram marcados automaticamente.

## 10. Histórico

- 2026-11-04: especificação e marcadores criados.
- 2026-11-04: /speckit planing interpretado como planejamento da 017; preparados plano e quatro complementos. Pesquisa nova em Context7 (Node 22.20.0, Zod 4.6.7 e OpenRouter), complementada por fontes oficiais SQLite/OpenRouter. Nenhum código de aplicação, tarefa de implementação ou aprovação humana produzido nessa fase.
- 2026-11-04: /speckit task produziu 31 tarefas para revisão, preservando P-1 a P-6, D-1 a D-10 e G-3 como dependências explícitas. Nenhuma execução ou revisão humana presumida nessa fase.
- 2026-11-04: /speckit implement autorizou a implementação técnica com as premissas registradas, mantendo revisões formais pendentes. Progresso real nas tarefas e evidências.
