# Checklist 016 — Trace persistido e logs JSON

Referências: [spec](../spec.md), [plano para revisão](../plan.md), [tarefas para revisão](../tasks.md), [constituição](../../constitution.md).

## Verificações da especificação

- [x] Memória, comando de especificação e constituição lidos; próximo número livre 016 conferido.
- [x] HTTP/erros, schema de entrada, trace, métricas, ciclo de vida do turno, resumo e persistência SQLite atuais inspecionados.
- [x] Context7 consultado para HTTP/SQLite nativos na linha Node 22, sem antecipar implementação.
- [x] Pedido, contexto, cinco histórias, 25 requisitos funcionais e 13 critérios EARS registrados.
- [x] requestId no corpo/header interpretado explicitamente como resposta com ID gerado pelo servidor; sem idempotência implícita.
- [x] requests/trace_events e src/obs/logger.ts preservados como restrições explícitas do usuário.
- [x] Consulta somente leitura, trace causal, métricas parciais/nulas, cancelamento e efeitos já confirmados distinguidos.
- [x] Payload SQLite separado da whitelist de metadados dos logs; conteúdo livre/segredos não tratados como seguros por estarem no trace público.
- [x] Q-1/Q-2 apresentadas ao usuário; P-1/P-2 condicionais, sem resposta/aprovação presumida.
- [x] Escopo, fora de escopo e lacunas para planejamento delimitados; plano/tarefas somente marcadores.
- [x] Conferência final: quatro documentos, 25 requisitos, 13 critérios EARS e 21 links locais sem destinos ausentes; nenhuma revisão humana marcada.

## Verificações do planejamento — 2026-11-02

- [x] /speckit.plain interpretado como planejamento da última feature 016; memória, comando local, spec e constituição consultados.
- [x] Context7 consultado com versão Node 22.20.0 para SQLite/HTTP/streams; documentação primária SQLite complementa JSON/CHECK/FK.
- [x] Arquitetura HTTP → serviço → Store, port explícito, captura causal e pontos de erro/abort/finalização documentados.
- [x] requestId UUID v4, envelope GET, erros, métricas por disponibilidade e projeções separadas propostos nos contratos/dados.
- [x] Consistência transacional, ordem por seq, idempotência de gravação sem replay e compatibilidade não destrutiva do SQLite definidas no desenho.
- [x] Propriedade de answer/resumo, uso pendente antes de finally e drain antes de fechar Store tratados como riscos de integração com testes previstos.
- [x] Status preparado/selagem antes da resposta distinguidos de entrega ao cliente; R-1 registrado como refinamento a revisar, sem garantia banco/socket.
- [x] Logger JSONL metadata-only, backpressure/erro/limites/flush propostos sem bloquear chat nem duplicar write aceito.
- [x] research.md, data-model.md, contracts/README.md e quickstart.md preparados e ligados ao plano, com matriz futura dos treze critérios.
- [x] Plano não responde Q-1/Q-2, não marca revisões e mantém tarefas como marcador; sem código/exemplo executável/teste de aplicação.
- [x] Conferência final: oito documentos, 83 links locais sem destino ausente e quatro exemplos JSON com sintaxe válida; 25 requisitos/13 critérios preservados e nenhuma aprovação humana marcada.

## Verificações da decomposição em tarefas — 2026-11-02

- [x] Memória, comando local de tarefas, constituição, spec/plano e quatro complementos lidos; feature 016 identificada sem ambiguidade.
- [x] 29 tarefas abertas definidas com dependências, entrega e critério verificável de pronto; nenhuma implementação iniciada.
- [x] Gates H-1/H-2 e G-1 explícitos; Q-1/Q-2/R-1 e revisões humanas não presumidos pelo comando de tarefas.
- [x] Testes junto das entregas e matriz dos treze critérios, incluindo prefixo parcial, métricas desconhecidas, commit/abort/shutdown e origem única de eventos.
- [x] Atualização/validação dos complementos e exemplos afetados incluída; verificação final da 016 separada dos resultados anteriores da 015.
- [x] Marcadores atuais de spec/plano/quickstart ajustados para tarefas definidas, preservando histórico e revisões pendentes.
- [x] Validação documental: oito arquivos, 127 links locais existentes, quatro exemplos JSON parseáveis, 29 IDs únicos/em ordem e abertos, 93 dependências de tarefas apontando para predecessoras e matriz CA-1 a CA-13 completa; sem erros de codificação/substituição ou espaços finais e sem revisão humana marcada.

## Implementação autorizada — 2026-11-02

- [x] Pedido posterior /speckit.implement com exemplo de request/trace/log registrado como autorização técnica, sem converter Q-1/Q-2/R-1 ou revisões formais em aprovação.
- [x] Domínio, projeções, RequestStore/mock/SQLite, ledger/serviço e logger JSONL implementados, com testes de lógica.
- [x] /chat correlacionado antes de validação; requestId em JSON/header, finalização de sucesso/erro/cancelamento e GET somente leitura implementados.
- [x] userId do exemplo incorporado após validação/projeção no SQLite/GET, com null/flags se inseguro e exclusão dos logs.
- [x] Eventos observados na origem; answer promovido após append; fallback/resumo sem replay e callbacks da CLI preservados.
- [x] Gate Node 22 de SQLite/JSON/CHECK/FK/rollback/reabertura/ocupação executado; recursos externos preservados e DDL incompatível recusado sem reset.
- [x] Abort com usage pendente, resumo proprietário/shared, callback tardio, captura acima de limites e shutdown antes de fechar recursos cobertos em testes.
- [x] Typecheck passou no Node 22.20.0 após o último ajuste; exemplo offline da 014 passou e whitespace foi conferido. Histórico das tentativas de suíte com subprocessos preservado nas [evidências](../validation.md).
- [x] Validação final após correção do startup: 384 testes passaram com dois workers no Node 22.20.0, zero falhas/cancelamentos/skips/todo, em 132,12 s; 35 testes novos. T016-02 a T016-29 concluídas com evidências, T016-01 permanece aberta.
- [x] Documentos conferidos: nove arquivos, links locais existentes, quatro exemplos JSON válidos também nos schemas aplicáveis, 29 tarefas/93 dependências em ordem. Nenhuma revisão humana marcada automaticamente.

## Pendências reais

- [ ] Q-1: confirmar payloads do trace sanitizado ou somente metadados no SQLite.
- [ ] Q-2: confirmar erro de persistência ou resposta degradada quando a gravação falhar.
- [ ] Revisão humana da spec/premissas P-1 a P-5.
- [ ] Revisão humana do plano/complementos, incluindo sanitização/limites, R-1, propriedade de eventos e tratamento de falhas.
- [ ] Revisão humana formal das 29 tarefas; passagem explícita para implementação já recebida no comando posterior.
- [ ] Revisão humana final da implementação e das políticas operacionais P-1/P-2/R-1.

Histórico: especificação, planejamento e decomposição foram somente documentais. A implementação posterior altera HTTP, Store, logger e captura/métricas do chat, preservando efeitos/contratos anteriores fora do escopo. Testes anteriores da 015 não são usados como prova da 016. Nenhum .env foi lido/criado, banco real foi usado nos testes ou branch/commit/revisão humana foi marcado automaticamente. Revisão final permanece separada da validação técnica.
