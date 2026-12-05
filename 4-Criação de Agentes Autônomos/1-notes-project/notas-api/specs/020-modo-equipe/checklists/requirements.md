# Checklist de requisitos — Feature 020

Referências: [especificação](../spec.md), [plano](../plan.md), [tarefas](../tasks.md), [constituição](../../constitution.md).

## Verificações realizadas

- [x] Próximo identificador livre conferido: 020.
- [x] Memória do projeto, constituição e comando local de especificação lidos.
- [x] Contexto, histórias, requisitos numerados, aceites EARS, escopo e questões em aberto registrados.
- [x] Inspecionados roteamento, limites globais, aprovação, trace persistido e renderização web.
- [x] Restrição src/team/ e saída next/brief registradas como pedido do usuário.
- [x] Grafia withStructuredOutput conferida no código e via Context7; nenhum código antecipado.
- [x] Papéis separados; autorização não depende de prompts ou decisões do supervisor.
- [x] Blackboard isolado por request e distinção entre evidência, plano e resultado especificados.
- [x] Handoff contempla produção, consulta persistida, ocultação e painel.
- [x] Compatibilidade das rotas e registros existentes incluída nos aceites.
- [x] Teto oito registrado sem presumir sua unidade; conflito com limite global explicitado.
- [x] Perguntas Q-1/Q-2 enviadas ao usuário; ausência de resposta não tratada como aprovação.
- [x] Plano e tarefas criados apenas como marcadores; constituição global preservada.
- [x] Links internos e rastreabilidade RF/CA revisados durante a elaboração.

## Pendências reais

- [x] Q-1 respondida pelo usuário: oito handoffs para especialistas; demais chamadas sujeitas ao teto global.
- [x] Q-2 esclarecida pelo exemplo de implementação: analista factual sem propostas/soluções; planejador sem tools e executor sem bypass preservados.
- [ ] Q-3 definida: seleção exclusivamente explícita ou também automática.
- [x] Critério CA-11 atualizado para oito handoffs e bloqueio do nono.
- [ ] Revisão humana da especificação realizada.
- [x] Autorização direta para elaborar o planejamento registrada pelo comando /speckit.plan; não equivale a aprovação formal dos requisitos.

Estado: especificação ainda com Q-1/Q-2 abertas; planejamento técnico proposto por comando explícito do usuário, sem aprovação humana formal. Nenhuma implementação, teste ou publicação realizada.

## Planejamento — 2026-11-08

- [x] Comando local de planejamento lido; feature 020 identificada pela última solicitação sem ambiguidade.
- [x] Plano atualizado com arquitetura, integração, arquivos afetados, decisões, riscos e testes node:test.
- [x] research.md, data-model.md, contracts/README.md e quickstart.md criados com links relativos.
- [x] Pesquisa Context7 sobre estado/subgrafos e saída estruturada com metadados registrada.
- [x] Teto oito mantido como proposta condicionada; limites globais compartilhados preservados.
- [x] Supervisor incluído no desenho de retries, usage e contabilização de tokens.
- [x] Controle de papéis no dispatcher e propagação de ApprovalRequired previstos.
- [x] Compatibilidade SQLite v1/v2 investigada; freeze histórico e snapshots v3 planejados.
- [x] Consultas de status, cliente web e trace contemplam v3 sem reclassificar histórico.
- [x] Contratos e cenários ilustrativos diferenciados de comportamento disponível.
- [x] example.ts dispensado com justificativa, sem API local inexistente apresentada como executável.
- [ ] Q-1/Q-2/Q-3 resolvidas pelo usuário.
- [ ] Propostas de conclusão, limites de conteúdo e Handoff revisadas (Q-4).
- [ ] Revisão humana do plano realizada.
- [x] Autorização explícita /speckit.implements registrada, sem simular revisão humana formal.


## Decomposição em tarefas — 2026-11-08

- [x] Comando local de tarefas, spec, constituição, plano e quatro complementos lidos.
- [x] Feature 020 mantida, sem duplicar pasta nem alterar outra feature.
- [x] Marcador tasks.md substituído por tarefas numeradas com dependências e critérios verificáveis de pronto.
- [x] Ordem respeita freeze histórico antes de ampliar enums e exposição de team após integração compatível.
- [x] Cada tarefa técnica dimensionada para um commit com testes pertinentes.
- [x] Tarefas humanas e pendências Q-1/Q-2/Q-3/Q-4 registradas sem presumir aprovação.
- [x] RF-1 a RF-17 e CA-1 a CA-15 rastreados às tarefas.
- [x] Validação e atualização dos complementos, quickstart e evidências previstas; example.ts continua opcional justificado.
- [x] Sem código implementado, testes executados ou tarefas técnicas marcadas concluídas.
- [ ] Decisões pendentes e revisões humanas registradas de fato.
- [x] Implementação autorizada e T020-01 a T020-21 tecnicamente concluídas, com evidências.

A decomposição é um resultado documental concluído. Isso não conclui a feature nem resolve a unidade do teto oito.


## Implementação e validação — 2026-11-08

- [x] next/brief estruturado e done conforme exemplo novo do usuário.
- [x] Oito handoffs confirmados e testados; supervisor/retries no orçamento global.
- [x] Analista factual, planejador sem tools e executor sem bypass de autorização/aprovação.
- [x] Blackboard isolado, dados de ferramentas com proveniência e pendências factuais.
- [x] Trace inline/persistido com Handoff público sem copiar o brief privado.
- [x] DDL histórico congelado, v3 adicionado e consultas/status compatíveis.
- [x] Aprovar uma vez, negar e expirar verificados via HTTP sem banco de trabalho.
- [x] Typecheck backend/web, 477 testes completos em execução serial, 62 dirigidos finais e quatro testes SQLite finais passando.
- [x] 17 testes web, build e smoke de navegador Handoff passando.
- [x] Documentos complementares, READMEs e evidências atualizados.
- [x] Falhas iniciais de concorrência registradas; nenhum prazo/checagem de teste reduzido.
- [ ] Revisões humanas formais da especificação/plano/entrega realizadas.
- [ ] Escolha explícita do usuário sobre ampliar team para seleção automática.

Estado atual: modo team explícito implementado e validado localmente; pendência de seleção automática não muda o roteador antigo. Sem commit, push ou deploy.
