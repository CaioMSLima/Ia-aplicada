# Tarefas 019 — Deploy web no Pages via Actions

Data: 2026-11-06. Decomposição solicitada por `/speckit.task`, referente à última feature indicada, 019. O pedido autoriza produzir estas tarefas; não constitui resposta a Q-1, revisão humana automática ou autorização de implementação/publicação.

Referências: [especificação](./spec.md), [plano](./plan.md), [pesquisa](./research.md), [dados](./data-model.md), [contratos](./contracts/README.md), [quickstart](./quickstart.md), [checklist](./checklists/requirements.md), [constituição](../constitution.md).

## Progresso anterior preservado

- [x] P019-01 — Autorizar e elaborar o planejamento e seus complementos: pedido `/speckit.plan` em 2026-11-06; plano, pesquisa, dados, contratos e quickstart produzidos para revisão.
- [x] P019-02 — Decompor o plano em tarefas: pedido `/speckit.task` em 2026-11-06; tarefas, dependências e critérios de pronto documentados nesta fase.

O item anterior que agrupava “revisar humanamente o plano e decompor tarefas” foi separado: somente a produção documental foi atendida naquela fase. As revisões humanas permanecem abertas em H019-01 e H019-02. As conclusões técnicas posteriores estão marcadas individualmente e descritas no registro de implementação ao final.

## Decisões e revisão

- [ ] T019-00 — Resolver Q-1 e registrar o destino de publicação. Dependências: resposta explícita do usuário; bloqueada enquanto ausente. Pronto: caminho público e destino compatível registrados na spec, plano, contratos e quickstart, preservando /opspilot/ local; /notas-api/ continua recomendação, não escolha presumida. Se /opspilot/ for escolhido, documentar o destino real sem renomear repositório ou configurar DNS automaticamente. Evidência: decisão registrada e documentos coerentes. Escopo de um commit documental.
- [ ] H019-01 — Revisar humanamente a especificação. Dependências: T019-00. Pronto: revisão real dos 14 RF, 13 CA e limites registrada, com observações resolvidas ou pendências explícitas; não marcar pelo simples comando de próxima fase.
- [ ] H019-02 — Revisar humanamente plano/tarefas e autorizar a implementação. Dependências: H019-01. Pronto: decisões D-1 a D-9, inclusive guard da API no Pages, baseline de actions e limites de concorrência revisados; autorização de implementar registrada. Não inclui commit, push ou publicação remota por inferência.

## Implementação local e testes

As tarefas técnicas devem caber individualmente em um commit; os commits não são executados automaticamente por esta lista. Caminhos ainda inexistentes são alvos previstos, não arquivos implementados. Sem delegação a outros agentes pressuposta.

- [ ] T019-01 — Verificar pré-requisitos remotos e fixar referências das actions. Dependências: H019-02 para início da implementação; acesso de leitura ao remoto para verificações administrativas. Pronto: branch de publicação atual, disponibilidade de Pages/Actions, fonte GitHub Actions e regras existentes do ambiente registradas; SHAs das actions propostas conferidos em fontes oficiais com comentário de versão e compatibilidade do runner. Atualizar research.md e quickstart.md. Falta de acesso deve virar bloqueio explícito de publicação, sem inventar confirmação, PAT ou alterar configurações. Parte documental de um commit; configuração administrativa fica em T019-10.
- [x] T019-02 — Implementar a regra pura de configuração da API no Pages e seus testes node:test. Dependências: H019-02. Pronto: mesma origem estática e HTTP no host Pages retornam orientação de configuração; API HTTPS externa validada é permitida; contexto local mantém HTTP e preferências. Cobrir host github.io com limite de domínio para não classificar github.io.exemplo como Pages, URL inválida pela validação existente e nenhuma chamada de rede na regra. Reutilizar schemas atuais em web/; testes passam sem chave ou API real. Entrega independente do destino Q-1 após revisão.
- [x] T019-03 — Integrar a regra ao envio do chat e validar a orientação na UI. Dependências: T019-02. Pronto: envio no Pages sem API adequada não chama fetch, apresenta mensagem acessível e mantém a engrenagem utilizável; configurar HTTPS externa libera o fluxo. Teste de UI verifica zero POST à origem Pages e preserva trace/Aprovar/Negar com respostas simuladas. Não alterar comportamento local, banco ou contratos HTTP. Typecheck e testes pertinentes passam.
- [x] T019-04 — Implementar validação de base e distribuição com testes node:test. Dependências: H019-02; escolha T019-00 para o caso real de publicação. Pronto: normalizar base_path vazio e caminhos válidos, rejeitar traversal/query/fragmento/URL completa e divergência do destino aprovado; resolver scripts/CSS locais do HTML para arquivos dentro de dist e verificar sua existência. Fixtures devem exercitar base incorreta, arquivo ausente, symlink e nomes de arquivos proibidos sem abrir .env. Validador aceita apenas distribuição estática, sem dados locais/node_modules/backend. Script/comando proposto no package.json executa os testes; nenhum novo pacote sem necessidade demonstrada.
- [x] T019-05 — Criar smoke de navegador isolado para o build Pages. Dependências: T019-03, T019-04. Pronto: configuração própria em web/ usa preview com a mesma base do build e porta livre/strictPort; carrega e recarrega o subcaminho aprovado, verifica ausência de 404 de assets e acesso às configurações. O smoke não inicia a API da raiz, não usa modelo externo e encerra apenas processos próprios. Testes locais existentes de /opspilot/ permanecem executáveis; registrar como restaurar o build local após a validação. Smoke passa no navegador de teste.
- [x] T019-06 — Implementar verificação de elegibilidade de revisão e seus testes. Dependências: H019-02, T019-01 para confirmar nome da branch e contrato real de consulta. Pronto: consulta HEAD remoto recebe token temporário sem registrá-lo, compara à revisão do run e distingue elegível, branch/revisão inelegível e falha de consulta. Testes simulam SHA igual, revisão antiga, ref diferente e falha remota; revisão antiga pula publicação e erro falha fechado. Planejar execução após espera no ambiente, imediatamente antes do deploy; não depender de resultado obtido antes dessa espera. Nenhuma escrita remota ou publicação nos testes.
- [x] T019-07 — Criar workflow completo de build/upload/deploy com validações antes da entrega. Dependências: T019-00, T019-01, T019-03, T019-04, T019-05, T019-06. Pronto: `.github/workflows/deploy.yml` usa push/main e workflow_dispatch/main, checkout da revisão, Node 22.20+ família 22 e lockfile web; testes, typecheck/build, validador e smoke passam antes do upload exclusivo de web/dist. Upload-pages-artifact e deploy-pages usam o mesmo artefato github-pages; deploy tem needs: build, ambiente/URL oficiais e elegibilidade após espera. Permissões somente contents: read no build e pages/id-token write no deploy; configure-pages não habilita serviço automaticamente. Grupo exclusivo com cancel-in-progress false, ausência de PR/publicação alternativa e regras de branch protegem o fluxo. Validação sintática/semântica do YAML e cenários de skip/falha conferidos, sem snapshots que apenas repetem o YAML. Arquivo fica revisável localmente, sem push ou deploy nesta tarefa.
- [x] T019-08 — Atualizar README principal e web/README, conciliando documentos complementares. Dependências: T019-07. Pronto: ambos descrevem os comandos realmente implementados, base pública aprovada versus local, fonte Actions, branch, permissões, ambiente, disparo automático/manual, artefato, revisão antiga, diagnóstico e API HTTPS/CORS com origem sem caminho. Atualizar research.md, data-model.md, contracts/README.md e quickstart.md quando a implementação divergir do proposto, preservando decisões anteriores. Não criar example.ts sem necessidade; ele foi dispensado no plano. Conferir links e distinguir implementação local pronta de deploy observado. Não anunciar URL como ativa sem evidência.
- [x] T019-09 — Executar regressão local e registrar a configuração concreta para revisão. Dependências: T019-08. Pronto: instalação reproduzível, testes web incluindo regras/artefato, typecheck/build e smoke Pages verdes na família Node 22; desenvolvimento e build local /opspilot/ preservados. Conferir YAML, permissões, ausência de segredos/dados no artefato e matriz CA-1 a CA-13. Registrar versões, comandos, resultados e limites em validation.md da feature, atualizando checklist e estado real das tarefas. Nenhum teste deve escrever no banco de trabalho; não executar suíte backend se seu código não foi alterado. É validação local, não prova de Actions/Pages remoto.

## Publicação e evidências externas

- [ ] H019-03 — Revisar o resultado concreto e autorizar sua publicação remota. Dependências: T019-09. Pronto: workflow, READMEs, destino, permissões e evidências locais revisáveis apresentados; decisão real sobre disponibilizar o workflow na branch que publica registrada. Não marcar automaticamente por passar em testes. Produzir primeiro o resultado concreto; não pedir autorização antecipada para tarefas locais reversíveis já autorizadas.
- [ ] T019-10 — Conferir/configurar Pages e acompanhar a primeira publicação autorizada. Dependências: H019-03, acesso administrativo apropriado; bloqueada para configuração ausente ou publicação não autorizada. Pronto: Pages usa Source GitHub Actions, branch/ambiente têm proteção compatível e execução push ou manual na branch autorizada conclui upload/deploy com URL real. Validar acesso/reload e registrar run, SHA, URL e resultado. Não renomear/mover repositório, habilitar serviços além do escopo ou contornar revisão do ambiente. Commit/push e alterações remotas só conforme autorização explícita vigente; falta de acesso mantém a tarefa pendente com motivo. Registro de evidências cabe em um commit documental, sem presumir que configuração externa seja um commit Git.
- [ ] T019-11 — Validar integração HTTPS da API em ambiente de teste e encerrar a documentação com evidências reais. Dependências: T019-10 e URL/API HTTPS de teste com CORS adequado fornecida/disponível (Q-4). Pronto: chat, trace e proposta 202/Aprovar/Negar verificados sem mutação no banco de trabalho; URL/run e origem CORS observados registrados em validation.md e READMEs. Sem API disponível, marcar a dependência como bloqueio e registrar que o deploy estático foi validado separadamente, sem alegar CA-11 cumprido em produção. Evidências remotas de branch inelegível, falha e revisão antiga só são marcadas quando realmente exercitadas em revisão controlada; testes simulados não substituem run observado. Atualização final documental de um commit.

## Ordem e bloqueios reais

Resolver T019-00 → H019-01 → H019-02 antes da implementação. Após isso, T019-02 e a validação genérica de T019-04 não dependem de acesso administrativo remoto. T019-01 pode registrar falha de acesso sem interromper essas partes independentes; o bloqueio deve permanecer nas tarefas que exigem dados remotos confirmados. T019-07 depende do destino/branch/actions concretos. T019-10 é a entrega estática externa; T019-11 comprova integração da API e depende de Q-4. Não marcar toda a feature concluída enquanto aceites obrigatórios estiverem pendentes.

Q-1 continua sem resposta. Q-2 exige conferência remota, não só leitura dos ponteiros locais. Q-3 é a proposta D-1 a D-9 ainda sujeita a revisão. Q-4 não impede implementação/local ou deploy estático, mas impede comprovação de integração sem API de teste. Nenhuma dessas lacunas foi preenchida por contrato inventado.

## Rastreabilidade

| Requisito / aceite | Tarefas e evidências |
| --- | --- |
| RF-1 / CA-1, CA-2 | T019-01, T019-06, T019-07, T019-10 |
| RF-2 / CA-3 | T019-04, T019-05, T019-07, T019-09 |
| RF-3, RF-4 / CA-4 | T019-04, T019-07, T019-09, T019-10 |
| RF-5, RF-6 / CA-5, CA-6 | T019-01, T019-07, T019-09, T019-10 |
| RF-7 / CA-7 | T019-00, T019-04, T019-05, T019-09, T019-10 |
| RF-8 / CA-8 | T019-06, T019-07, T019-09, T019-11 |
| RF-9 / CA-3, CA-9 | T019-06, T019-07, T019-09, T019-10 |
| RF-10 / CA-11, CA-12 | T019-02, T019-03, T019-05, T019-11 |
| RF-11, RF-12 / CA-10, CA-12, CA-13 | T019-08, T019-10, T019-11 |
| RF-13 / CA-9, CA-13 | T019-08, T019-09, T019-10, T019-11 |
| RF-14 / CA-10 | T019-01, T019-08, H019-03, T019-10 |

Conclusão técnica exige dependências atendidas e critérios de pronto observados. Produção das tarefas não conclui implementação, testes, revisão humana ou publicação. Na fase de decomposição foram alterados somente artefatos documentais da feature 019; o registro posterior de implementação distingue código local validado de publicação externa pendente.


## Implementação técnica autorizada — 2026-11-06

/speckit.implement autorizou completar a implementação local e suas verificações, sem marcar revisões formais. Q-1 foi reapresentada e segue sem resposta. Para concluir as partes independentes, a configuração foi parametrizada por PAGES_BASE_PATH obrigatória, conferida contra metadados Pages; nenhuma base de produção foi escolhida. As dependências de destino/administração real de T019-04/05/07/08/09 permanecem em T019-00/01/10, enquanto seus critérios de implementação local parametrizada foram cumpridos com a fixture /notas-api/. Esse ajuste não declara publicação ou integração remota concluída.

T019-02 a T019-09 concluídas no escopo técnico local: 15 testes Node 22.20.0, typecheck/build, artefato e dois smokes Pages, cinco E2E locais anteriores e actionlint passaram; READMEs e complementos atualizados. Ver [evidências detalhadas](./validation.md). O build do checkout foi restaurado para /opspilot/.

T019-01 parcialmente executada: branch padrão remota main e SHAs das actions conferidos. A API pública retornou 404; configuração Pages/Actions/proteções não comprovada, portanto a tarefa continua aberta. T019-00/10/11 e H019-01/02/03 também continuam abertas. Não houve commit, push, configuração administrativa ou deploy. A revisão humana não foi simulada nem marcada pelo comando implement.
