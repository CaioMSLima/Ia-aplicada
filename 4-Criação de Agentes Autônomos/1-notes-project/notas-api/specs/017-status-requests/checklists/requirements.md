# Checklist 017 — Status dos requests

Referências: [especificação](../spec.md), [plano para revisão](../plan.md), [tarefas para revisão](../tasks.md), [constituição](../../constitution.md), [pesquisa](../research.md), [dados](../data-model.md), [contratos](../contracts/README.md), [quickstart](../quickstart.md).

## Verificações da especificação

- [x] Memória, instruções do projeto e constituição lidas; próximo número livre 017 conferido.
- [x] Inspecionados registros/métricas, observação/finalização, RequestStore/SQLite e rotas HTTP existentes.
- [x] Pedido, contexto, três histórias, 14 requisitos funcionais e dez critérios EARS registrados.
- [x] since em horas, padrão/limite propostos, limites temporais e validação explicitados.
- [x] Erro, cancelamento, duração e método de percentil distinguidos.
- [x] Falta de tokens de saída/custo nos registros existentes identificada sem fabricar valores ou resultados de testes.
- [x] Custo :free zero, dados incompletos, fallback misto e dupla contagem abordados.
- [x] Rota do agente e agrupamento pelo modelo final declarados como premissas propostas, com limites de atribuição claros.
- [x] Escopo, compatibilidade, privacidade, testes futuros e questões de planejamento registrados.
- [x] Plano e tarefas criados somente como marcadores, preservando a revisão entre fases.

## Verificações do planejamento — 2026-11-04

- [x] /speckit planing interpretado como autorização para elaborar o planejamento da feature 017 indicada na conversa, sem marcar revisão formal.
- [x] Comando local de planejamento, spec, constituição e caminhos de captura/Store/composição inspecionados.
- [x] Context7 consultado para Node 22.20.0, Zod 4.6.7 e OpenRouter; fontes oficiais complementam moeda, transações e datas.
- [x] Arquitetura HTTP → Service → Store e agregador puro definidos; relógio único, query estrita e leitura consistente projetados.
- [x] Side table proposta preserva DDL/snapshot/GET da 016; atomicidade, idempotência e reabertura tratadas sem reset ou backfill de uso.
- [x] Captura por envio e campo independente inclui roteamento, resumo, retries/fallback, uso em erro e adaptação de clientes opacos.
- [x] Propriedade owner/shared, escopos pendentes, selagem e callbacks tardios tratados sem duplicação ou replay.
- [x] knownSum/total nullable/unknownRequests, política legada conservadora e soma monetária decimal documentadas.
- [x] Contrato proposto de GET, erros e grupos por modelo final/rota, com exemplos JSON documentais e unidades explícitas.
- [x] research, data-model, contracts/README e quickstart criados; tarefas continuam sem decomposição e sem implementação.
- [x] Matriz CA-1 a CA-10 preparada com fakes, SQLite, paridade temporal, rollback, leitura pura e regressões; nenhuma execução de teste presumida.
- [x] Conferência documental final: oito arquivos lidos, 58 links locais com 23 destinos existentes, três exemplos JSON parseáveis, 14 RF e dez CA preservados, matriz CA-1 a CA-10 completa; nenhum item de revisão humana marcado.
- [x] Invariantes dos exemplos JSON conferidos: janela de 24 horas, contagens, cobertura, zero/vazio, percentis e envelope de erro. Isto valida exemplos documentais, não a aplicação futura.

## Verificações da decomposição em tarefas — 2026-11-04

- [x] /speckit task interpretado como pedido de tarefas da última feature 017, sem ambiguidade; comando local, memória, constituição, spec/plano e quatro complementos lidos.
- [x] 31 tarefas abertas definidas com IDs T017-01 a T017-31, dependências, área/entrega e pronto verificável; nenhuma implementação iniciada.
- [x] Gates humanos H-1/H-2/H-3 e técnico G-3 preservados; T017-01 não foi concluída pelo comando, e todas as técnicas dependem dela direta ou transitivamente.
- [x] P-1 a P-6, D-1 a D-10, contrato exato da porta e prova de separação dos subtotais legados mantidos como dependências, sem inventar aprovação/API implementada.
- [x] Cada entrega técnica inclui verificação; matriz CA-1 a CA-10 vincula query/tempo/contagens/cobertura/:free/percentis/grupos/erros/reabertura às tarefas.
- [x] Atualização de complementos/exemplos e validação final incluídas, distinguindo resultados anteriores da 016 de evidência futura da 017.
- [x] Marcadores de spec/plano/quickstart atualizados para tarefas definidas; item histórico de planejamento concluído preservado, sem revisão humana marcada.
- [x] Conferência final: oito documentos, 31 IDs únicos em ordem e abertos, 95 dependências válidas apontando para predecessoras, gate humano alcançável por todas as tarefas técnicas e matriz CA-1 a CA-10 completa. Os 14 RF foram preservados.
- [x] Validação documental: 64 links locais com 23 destinos existentes, três exemplos JSON parseáveis, nenhuma referência ausente/caractere de substituição ou revisão humana marcada. Nenhum teste/typecheck de implementação foi executado.

## Implementação autorizada — 2026-11-04

- [x] /speckit implement registrado como autorização para execução técnica, usando as premissas documentadas sem marcar revisão formal.
- [x] Domínio/query/projeções, custo decimal, cobertura, percentis e agregação global/rota/modelo implementados com testes.
- [x] RequestUsageLedger por request, escopos/handles e freeze no seal implementados; ausência/partial/opaco/tardio tratados sem replay.
- [x] RequestStore/mock/SQLite estendidos, com side table JSON estrita e commit/rollback/idempotência conjunta; DDL/GET v1 preservados.
- [x] G-3 executado no Node 22.20.0/SQLite 3.50.4: índice de expressão usado, bordas equivalentes e subtotais grafo/resumo sem sobreposição.
- [x] Captura no TurnModel/roteador e transporte estruturado preserva uso antes do parse semântico e contabiliza por envio; structuredUsage distingue capacidades antigas.
- [x] Resumo owner/shared, cancelamento, callbacks tardios e requests concorrentes com adapters compartilhados cobertos por testes.
- [x] GET /status conectado ao startup e serviço com leitura única/relógio injetável, no-store, erros sanitizados e nenhuma observação criada por consulta.
- [x] Benchmark offline de 100/1.000/10.000 requests em memória/SQLite executado, sem truncamento; tempos/heap e limites registrados.
- [x] Typecheck passou; suíte final de 424 testes passou, zero falhas/cancelamentos/skips/todo, Node 22.20.0 com concorrência antes do glob. Tentativa intermediária com timeouts preexistentes preservada nas [evidências](../validation.md).
- [x] Três exemplos JSON documentais validados nos schemas locais reais; README/contratos/dados/research/quickstart/plano/tarefas alinhados ao comportamento final.
- [x] T017-02 a T017-30 concluídas somente após validação; T017-01/T017-31 e revisões humanas continuam abertas.
- [x] Conferência final da implementação: nove documentos, 88 links locais com 31 destinos existentes, três exemplos JSON válidos nos schemas, dez aceites preservados e 29 tarefas técnicas concluídas. Sem caracteres de substituição, whitespace inválido ou revisão humana marcada automaticamente.

## Pendências reais

- [ ] Revisão humana formal da especificação e premissas P-1 a P-6; pedido de planejamento registrado sem confirmação individual.
- [ ] Revisão humana do plano e quatro complementos, incluindo decisões D-1 a D-10, atribuição de custo e cobertura legada.
- [x] Gate técnico G-3 executado: constraints/índice/query temporal no SQLite embarcado e ausência de sobreposição dos subtotais legados comprovados; ver evidências.
- [ ] Revisão humana formal das tarefas; passagem explícita para implementação já recebida em /speckit implement, sem confirmar individualmente as premissas.
- [ ] Revisão humana final da implementação, cobertura histórica e limites operacionais; T017-31.

Nenhuma aprovação humana foi marcada. A entrega de especificação foi seguida pelo planejamento autorizado em /speckit planing e pela decomposição em /speckit task, mantendo os itens originais como histórico. As fases anteriores foram documentais; a implementação posterior alterou a aplicação e executou as validações reais da 017 descritas acima e nas evidências. O terminal/node_repl falharam na inicialização pelo sandbox; os arquivos do projeto foram consultados/escritos pelas ferramentas de filesystem, e a skill Context7 foi lida por comando de leitura escalado.
