# Checklist 019 — GitHub Pages via Actions

Referências: [spec](../spec.md), [plano pendente](../plan.md), [tarefas pendentes](../tasks.md), [constituição](../../constitution.md).

- [x] Memória, constituição e comando local de especificação lidos.
- [x] Próximo número livre 019 e ausência de workflow atual conferidos.
- [x] Scripts web, base /opspilot/, READMEs, remoto notas-api e branch local main inspecionados.
- [x] Documentação atual oficial consultada por Context7 e web.
- [x] Histórias, requisitos numerados e critérios EARS definidos.
- [x] Upload/deploy Pages, permissões, dependência do artefato, ambiente e URL contemplados.
- [x] Falhas, concorrência, ausência de segredos e separação da API contempladas.
- [x] Atualização operacional dos dois READMEs incluída como entrega futura; nota de status atual adicionada nesta fase.
- [x] Divergência entre caminho atual e URL padrão registrada e apresentada ao usuário em Q-1.
- [x] Plano e tarefas criados apenas como marcadores; nenhuma revisão humana marcada.
- [x] Links locais dos quatro documentos da feature validados; contagem conferida: 14 requisitos e 13 critérios EARS.
- [ ] Resposta de Q-1 e atualização coerente dos requisitos/aceites.
- [ ] Confirmar branch remota, configuração e disponibilidade de Pages no planejamento.
- [ ] Revisão humana da especificação e autorização de planejamento.
- [ ] Planejamento, revisão, tarefas e implementação em fases posteriores.
- [ ] Validação técnica do workflow/build e publicação remota observada.

Estado: rascunho, com decisão real pendente. Nenhum YAML criado, base alterada, teste/build executado ou deploy realizado nesta fase documental. A falta de URL de API não bloqueia o deploy estático, mas impede afirmar integração remota comprovada.


## Planejamento solicitado — 2026-11-06

- [x] /speckit.plan identificado sem ambiguidade como feature 019.
- [x] Comando de planejamento, memória, constituição e especificação lidos; número, slug e histórico preservados.
- [x] Scripts, lockfile, configuração Vite, settings e harness E2E web conferidos.
- [x] Documentação Vite e GitHub Pages consultada via Context7; contratos oficiais das actions e concorrência conferidos na web.
- [x] Plano, research.md, data-model.md, contracts/README.md e quickstart.md produzidos.
- [x] Base recomendada /notas-api/ e preservação local /opspilot/ documentadas como proposta condicionada a Q-1.
- [x] Build/deploy, permissões mínimas, ambiente, artefato, erros e estratégia contra revisão antiga planejados.
- [x] Lacuna do default location.origin no Pages registrada; proposta de orientação antes do fetch e testes sem alterar backend.
- [x] Branch main e origin/HEAD local conferidos; ausência de gh e falta de verificação administrativa remota registradas.
- [x] Matriz CA-1 a CA-13 e roteiro distinguem validação local, workflow futuro e deploy remoto observado.
- [x] example.ts dispensado por ausência de contrato executável novo; não foi criado exemplo fictício.
- [ ] Responder Q-1 antes de concretizar destino público.
- [ ] Confirmar configuração Pages/Actions e branch remota atual.
- [ ] Revisar humanamente especificação e decisões D-1 a D-9.
- [ ] Revisar plano e autorizar decomposição de tarefas.
- [ ] Implementar, executar testes/build e validar publicação quando autorizado.

Os itens históricos da especificação foram preservados. A produção do planejamento foi atendida pelo comando do usuário; nenhuma revisão humana foi marcada. Nenhum arquivo de workflow, código da aplicação ou configuração remota foi alterado neste turno.

Conferência documental final do planejamento: oito documentos da feature com links locais válidos e leitura UTF-8 sem caracteres de substituição; 14 requisitos e 13 critérios de aceite preservados. Não houve execução de testes, build ou deploy, pois o turno produziu somente documentação.


## Decomposição solicitada — 2026-11-06

- [x] /speckit.task identificado como feature 019 sem ambiguidade; comando de tarefas, spec, constituição, plano e complementos consultados.
- [x] Tarefas T019-00 a T019-11 ordenadas por dependência e com critérios verificáveis de pronto; cada entrega técnica dimensionada para um commit.
- [x] Planejamento concluído preservado em P019-01; decomposição documental registrada em P019-02, sem concluir tarefas técnicas.
- [x] Revisões humanas desmembradas da produção documental e mantidas abertas em H019-01 a H019-03.
- [x] Dependências de Q-1, branch/configuração remota e API HTTPS de teste explicitadas sem presumir resposta ou acesso.
- [x] Testes de regra da API, distribuição, smoke isolado e revisão antiga incluídos com documentação e regressão local.
- [x] Matriz relaciona os 14 RF e 13 CA às tarefas; evidência simulada/local separada de run e deploy observados.
- [x] Atualização e validação de research, data-model, contracts e quickstart incluídas; example.ts continua dispensado conforme plano.
- [x] Spec/plano atualizados para refletir decomposição, preservando o histórico e as revisões pendentes.
- [ ] Resolver Q-1 e verificar dados remotos antes de concretizar a publicação.
- [ ] Revisar humanamente especificação/plano/tarefas e autorizar implementação.
- [ ] Implementar, validar localmente e posteriormente comprovar publicação/integracão remota conforme as tarefas.

O item histórico de autorização de decomposição foi atendido pelo pedido do usuário; a revisão formal do plano continua pendente. Não houve implementação, teste, build, commit, push, alteração de configuração remota ou deploy neste turno.

Conferência documental da decomposição: links locais e UTF-8 dos oito documentos válidos; 12 tarefas/decisões T019, três revisões humanas abertas e duas entregas documentais concluídas. IDs únicos, referências a IDs existentes e nenhuma tarefa técnica/revisão humana marcada como concluída.


## Implementação autorizada — 2026-11-06

- [x] /speckit.implement autoriza trabalho técnico local; revisões formais preservadas abertas.
- [x] Q-1 reapresentada; workflow exige PAGES_BASE_PATH e confere metadados, sem escolher destino silenciosamente.
- [x] Branch padrão main e SHAs oficiais verificados por leitura remota; consulta pública Pages/repo 404 registrada sem inferências.
- [x] Workflow build/deploy, permissões mínimas e ambiente implementados; actionlint 1.7.12 passou.
- [x] Regra da API no Pages, orientação antes do fetch, validador de distribuição e elegibilidade de revisão implementados.
- [x] Instalação isolada Node 22.20.0 e 15 testes node:test passaram; typecheck/build e artefato Pages passaram.
- [x] Dois testes de navegador Pages passaram com trace e ambas as decisões simuladas, zero POST estático/HTTP e recarga sem 404.
- [x] Build padrão /opspilot/ restaurado no checkout e cinco E2E anteriores passaram, preservando o servidor do usuário.
- [x] READMEs, plano, pesquisa, dados, contratos, quickstart e tarefas atualizados; evidências em validation.md.
- [x] Configuração temporária de teste removida; sem dependência nova ou alteração de lockfile.
- [ ] Q-1 respondida e PAGES_BASE_PATH configurada no remoto.
- [ ] Configuração Pages/Actions/ambiente conferida por acesso administrativo apropriado.
- [ ] Revisões humanas formais e autorização de disponibilizar/publicar o workflow registradas.
- [ ] Run Actions, deploy e URL pública observados.
- [ ] Integração HTTPS remota CA-11 comprovada em API de teste apropriada.

As tarefas técnicas locais T019-02 a T019-09 foram concluídas após validação; T019-00/01/10/11 continuam abertas por dependências externas. Sem commit, push ou deploy. Build/testes locais não equivalem a publicação remota. O incidente de dependência bloqueada no Windows e a restauração do checkout foram registrados nas evidências.
