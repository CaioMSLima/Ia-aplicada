# Tarefas 020 — Modo equipe

Data: 2026-11-08. Estado: implementação técnica local validada por autorização de /speckit.implements. T020-01 a T020-21 concluídas; T020-00 parcialmente resolvida, revisões humanas formais pendentes.

Referências: [especificação](./spec.md), [plano](./plan.md), [constituição](../constitution.md), [pesquisa](./research.md), [dados](./data-model.md), [contratos](./contracts/README.md), [quickstart](./quickstart.md), [checklist](./checklists/requirements.md).

Cada tarefa técnica representa um commit pequeno e verificável, com seus testes pertinentes. Os caminhos novos são os propostos no plano; a implementação deve confirmar os consumidores reais. As tarefas humanas são registros de decisão, não commits de código nem aprovações automáticas.

## Esclarecimentos e revisão

- [ ] T020-00 — Registrar as respostas às questões Q-1/Q-2/Q-3 e consolidar seus efeitos nos documentos. Dependências: resposta explícita do usuário; bloqueada enquanto ausente. Pronto: definir a unidade do teto oito, se supervisor/roteador/conclusão/retries contam, confirmar matriz de papéis e decidir team explícito ou automático. Atualizar RF-14/CA-11, D-1/D-2/D-3 e complementos sem apagar o histórico das propostas. Se automático for escolhido, documentar critérios e prioridade em relação às rotas atuais antes de codificar. Não converter silêncio em decisão.

- [ ] H020-01 — Revisar a especificação esclarecida. Dependências: T020-00. Pronto: revisão humana registrada com resultado real e pendências; não marcar apenas porque foi solicitado planejamento ou tarefas.

- [ ] H020-02 — Revisar plano e contratos técnicos para implementação. Dependências: H020-01. Pronto: revisão humana registrada sobre Handoff público/ocultação, término done, limites do blackboard e snapshot v3; divergências resolvidas em plano/dados/contratos. Solicitação explícita futura de implementação deve ser registrada como autorização de trabalho, sem inventar revisão formal.

## Base de compatibilidade e domínio

- [x] T020-01 — Congelar schemas/DDL históricos de requests v1/v2 e adicionar fixtures independentes. Dependências: H020-02. Pronto: SQL e validação antigos deixam de depender dos enums correntes; bancos v1/v2 anteriores abrem sem alteração de dados ou DDL. Testes SQLite :memory: usam DDL estático anterior, verificam reabertura e preservação de usage/202. Nenhum suporte a team anunciado ainda.

- [x] T020-02 — Definir schemas puros de decisão e blackboard. Dependências: H020-02. Pronto: src/domain/team.ts valida next/brief, destinos e término acordados, proveniência, contribuições e limites de tamanho/UTF-8 revisados. Casos inválidos, propriedades extras, excesso de dados e plano confundido com resultado são cobertos por node:test. Domínio sem I/O; não criar tabela ou persistência para blackboard.

- [x] T020-03 — Adicionar contratos de rota, nós e Handoff com validação versionada. Dependências: T020-01, T020-02. Pronto: team é aceito no contrato selecionável; novos nós e evento handoff são tipados; snapshots v3 são discriminados de v1/v2, que continuam rejeitando novos eventos/rotas. Preparar enum de inferência para supervisor/especialistas. Testes validam versão correta, destino inválido e combinações inválidas de tipo/nó. Não ativar a rota no runtime até T020-17.

- [x] T020-04 — Implementar projeção pública de Handoff inline/persistido. Dependências: T020-03. Pronto: from/to e brief público seguem contrato revisado, com sanitização, metadata_only, secret_pattern e size_limit; conteúdo bruto não vaza pelo inline. Persistido preserva seq/ocultação e admite brief null; inline usa a representação segura acordada. Testes de segredo, tamanho, quadro não serializado e sequência verificam comportamento, sem segredos reais.

## Persistência e consultas

- [x] T020-05 — Acrescentar família SQLite v3 sem substituir tabelas históricas. Dependências: T020-01, T020-03, T020-04. Pronto: requests_v3, trace_events_v3 e request_usage_v3 possuem CHECKs, FKs e criação idempotente transacional. Store salva/lê snapshots v3 atomicamente com usage; GET interno por requestId distingue as três versões e rejeita duplicidade entre famílias. Testes verificam rollback, reabertura, integridade e imutabilidade dos registros anteriores, usando :memory:.

- [x] T020-06 — Incluir v3 e team na consulta e agregação de status. Dependências: T020-05. Pronto: consulta parametrizada e validação de status leem v1/v2/v3 sem dupla contagem, preservam janela temporal e componentes desconhecidos do usage; agrupamento team só aparece quando houver dados. Testes misturam versões, falhas/cancelamentos e valores sem usage, sem backfill histórico.

## Supervisor e modelos

- [x] T020-07 — Criar porta SupervisorModel e adaptador estruturado instrumentado. Dependências: T020-02. Pronto: adaptador em src/team/ usa o padrão local de withStructuredOutput para next/brief, Zod, includeRaw, strict/jsonSchema e retries do SDK desativados; aceita signal/observador de tentativa. Fetch simulado cobre resposta válida/inválida, tool_calls inesperadas, erros de transporte e metadados ausentes. Não chamar provedor real nem duplicar roteador existente.

- [x] T020-08 — Integrar supervisor ao TurnModel e à composição de adaptadores. Dependências: T020-03, T020-07. Pronto: supervisor compartilha o orçamento, retry/fallback, usage ledger e ContextMeter do request, com nós de fallback corretos e contagem de cada envio físico uma vez. Injeções antigas continuam funcionando nas rotas antigas; capacidade supervisor ausente falha explicitamente ao usar team. Testes comprovam fallback, tokens desconhecidos, cancelamento e ausência de retry oculto do SDK.

## Estado, papéis e coordenação

- [x] T020-09 — Implementar estado e atualizações isoladas do blackboard. Dependências: T020-02. Pronto: estado em src/team/ cria defaults novos, aplica contribuições por papel sem permitir sobrescrever objetivo/autorização/contadores e fornece contexto com proveniência. Dados derivados entram na medição pela categoria existente prevista no plano. Testes intercalam dois requests, verificam imutabilidade, evidência compartilhada e falha por excesso de contexto.

- [x] T020-10 — Implementar allowlists e dispatcher de ferramentas por papel. Dependências: T020-02, T020-03. Pronto: analista só executa leituras; supervisor/planejador não recebem ferramentas nem as executam se o modelo inventar chamadas; executor usa apenas operações existentes. Nomes/argumentos são validados antes de executar; tool desconhecida/proibida não gera proposta nem efeito. Testes com spies conferem chamadas e observações rejected apropriadas.

- [x] T020-11 — Implementar comportamento do analista e do planejador. Dependências: T020-08, T020-09, T020-10. Pronto: analista contribui com evidências/hipóteses e nunca cria proposta de incidente; planejador produz somente plano sobre o quadro e não alega observação nova. Transcripts e tool calls permanecem coerentes com o papel ativo. Testes usam modelos roteirizados e confirmam proveniência e ausência de execução/proposta indevida.

- [x] T020-12 — Implementar executor com autorização compartilhada e propagação de aprovação. Dependências: T020-08, T020-09, T020-10. Pronto: mensagem original define authorizeMutation; brief/plano/blackboard não concedem privilégios. seenCallIds e consumedMutation abrangem todas as visitas ao executor. ApprovalRequired sobe intacto; não continuar após proposta nem encapsulá-la como erro comum. Testes cobrem pedido incompatível, callId repetido entre visitas, mutação repetida e não execução quando a aprovação é requerida.

- [x] T020-13 — Implementar supervisor e coordenação sequencial do subgrafo. Dependências: T020-04, T020-08, T020-09, T020-11, T020-12. Pronto: wrapper mantém estado do filho explícito; supervisor despacha somente decisão validada, registra um Handoff antes de entrar no especialista e retoma a coordenação com contribuições. done gera resposta sem tool/Handoff e com modelUsed correto. Não há observador duplicado, aplicação nova ou checkpointer. Testes cobrem sequência analista → planejador → done, decisão inválida, resposta terminal e erro após transferência.

- [x] T020-14 — Aplicar teto oito e limites globais na coordenação. Dependências: T020-13, T020-00. Pronto: unidade acordada tem contador fora do controle do modelo e checagem antes da nona unidade; não registrar Handoff que não foi despachado. Prazo, cancelamento, tools e tentativas LLM continuam globais, incluindo supervisor/retry/fallback. Testes determinísticos da fronteira oito/nove e de limite global menor passam sem elevar limites de produção para completar ciclos. Caso a unidade seja handoff, testar o contador de despacho isoladamente e integrar com o teto global real, sem prometer oito ciclos LLM completos.

## Integração e contratos públicos

- [x] T020-15 — Integrar team ao grafo pai e preservar gate/trace do request. Dependências: T020-05, T020-06, T020-14. Pronto: branch team usa contexto, execução, modelos e autorização já criados; resultado e deltas de trace são incorporados uma vez. Falha preserva eventos no observador; 202 interrompe o grafo. Testes do grafo confirmam route/modelUsed e regressão react/planExecute/reflect. Rota ainda não é exposta por alterações de entrada sem consumidor pronto.

- [x] T020-16 — Preparar contratos web e normalização para team/Handoff/v3. Dependências: T020-03, T020-04. Pronto: cliente e schemas web aceitam v3 sem perder v1/v2, reconhecem team e novos nós de action/fallback; handoff não aparece como unsupported. Testes cobrem inline seguro, payload ocultado, evento inválido e dados históricos. Nenhuma alteração de seletor de estratégia presumida.

- [x] T020-17 — Ativar seleção de team nas bordas e produtores de observação. Dependências: T020-15, T020-16, T020-00. Pronto: HTTP/CLI aceitam team e chamam a branch implementada; modo local mantém erro existente; entradas externas não podem fornecer blackboard/permissões. Novos snapshots são produzidos na versão compatível e GET/status usam v3. Se Q-3 definir escolha explícita, separar decisões automáticas sem mudar prioridades antigas; se definir automática, implementar somente os critérios previamente registrados em T020-00. Testes verificam entrada inválida, escolha explícita, ausência de strategy e retorno da observação.

- [x] T020-18 — Renderizar Handoff no painel “Ver raciocínio”. Dependências: T020-16. Pronto: rótulo Handoff e Origem/Destino/Objetivo legíveis, ordem e correlação preservadas, conteúdo ocultado sinalizado sem exibir quadro/prompt. Testes do painel ou smoke de navegador com fixtures verificam inline/persistido, falha do request e versões antigas. Não alterar fluxo de aprovação ou layout além do necessário.

- [x] T020-19 — Verificar integração de autorização e aprovação de incidentes. Dependências: T020-17, T020-18. Pronto: teste HTTP/aplicação em memória comprova 202 sem escrita, approve uma vez, deny/expire sem escrita e reconciliação sem duplicação. Cobrir troca de papéis, tentativa de bypass por plano/brief e preservação do comportamento legado de approvalMode. Não escrever no banco de trabalho nem usar modelo externo.

## Regressão e documentação

- [x] T020-20 — Executar regressão de isolamento, limites, snapshots e interface. Dependências: T020-06, T020-17, T020-18, T020-19. Pronto: suítes adequadas cobrem CA-1 a CA-15, incluindo cancelamento/fallback, requests intercalados, v1/v2/v3, status e trace após falha; typecheck/testes backend e web e build web passam. Não duplicar testes já suficientes: acrescentar somente lacunas demonstradas. Registrar comandos, versões, totais e falhas reais; não alegar sucesso se terminal/ambiente impedir execução.

- [x] T020-21 — Atualizar documentação operacional e complementos da feature. Dependências: T020-20. Pronto: especificação, plano, research, data-model, contratos e quickstart refletem as decisões e a implementação finais sem apagar o histórico. Documentar uso real da CLI/HTTP, teto acordado, papéis, Handoff e compatibilidade. Criar validation.md com evidências e limites; atualizar checklists/tarefas somente com conclusões verificadas. example.ts continua dispensado; se passar a ser útil, criar e executar exemplo que importe API local existente, ou manter entradas ilustrativas declaradas. Nenhuma publicação/commit/push presumida.

- [ ] H020-03 — Revisar a entrega e evidências. Dependências: T020-21. Pronto: revisão humana da implementação e dos critérios de aceite registrada, com pendências ou aprovação reais. Não marcar automaticamente por testes verdes; publicar ou fazer push depende da autorização vigente e fica fora deste comando.

## Ordem e bloqueios

T020-00 → H020-01 → H020-02 antecedem o trabalho de implementação no fluxo documentado. O comando atual autoriza a decomposição, sem resolver Q-1/Q-2/Q-3 ou substituir a revisão humana. Um pedido posterior explícito pode autorizar o trabalho técnico; registrar seu alcance sem marcar revisões formais fictícias e sem decidir Q-1 por silêncio.

Após a liberação, T020-01 e T020-02 são bases independentes. T020-01 deve preceder qualquer ampliação dos schemas compartilhados em T020-03 para evitar quebra dos bancos existentes. T020-17 só expõe team depois de coordenação, persistência e clientes compatíveis estarem preparados. Estas independências descrevem a ordem de trabalho; não solicitam delegação nem execução paralela de agentes.

Q-4 é revisão técnica dos contratos propostos, tratada em H020-02. Se revisão alterar o modelo de versão, projeção pública ou término, atualizar as tarefas dependentes antes de executá-las. Teto oito sem unidade bloqueia T020-14; não contornar aumentando o limite global ou escolhendo um contador silenciosamente.

## Rastreabilidade

| Requisitos / aceites | Tarefas principais |
| --- | --- |
| RF-1/2, CA-1/14 | T020-01/03/05/06/15/16/17/20 |
| RF-3/4, CA-2 | T020-02/07/08/13 |
| RF-5/6, CA-3/15 | T020-02/09/11/12/20 |
| RF-7/8, CA-4/5 | T020-10/11/19 |
| RF-9/10, CA-6/7/8 | T020-10/12/15/19 |
| RF-11/12, CA-9/13 | T020-03/04/05/13/15/20 |
| RF-13, CA-10 | T020-16/18/20 |
| RF-14/15, CA-11/12 | T020-00/08/14/20 |
| RF-16, CA-2/7/12/13 | T020-08/12/13/14/15/19/20 |
| RF-17, aceites completos | Testes de cada tarefa, T020-20/21 e H020-03 |

## Histórico

Na especificação e no planejamento este arquivo era marcador sem tarefas. O pedido /speckit.task de 2026-11-08 autoriza esta decomposição e a atualização de referências/checklist. Nenhuma marcação anterior de implementação concluída existia para preservar. Nenhuma tarefa acima foi executada nesta fase, e nenhum código, banco ou publicação foi alterado.


## Resultado técnico — 2026-11-08

/speckit.implements autorizou a implementação; o exemplo fornecido definiu done e reforçou o analista factual sem propostas/soluções. O usuário confirmou oito handoffs, resolvendo a parte de teto em T020-00. A matriz de papéis segue essas instruções. Não houve resposta explícita sobre seleção automática: a versão implementada mantém team apenas explícito, sem alterar o roteador automático existente. A possibilidade de seleção automática permanece aberta; por isso T020-00 não foi marcada integralmente concluída.

O código de T020-01 a T020-21 e seus critérios técnicos foram validados: typecheck, suíte completa serial de 477 testes, regressão dirigida final de 62 testes, quatro testes finais SQLite, 17 testes web, build e smoke Handoff no navegador. Ver [evidências e limites](./validation.md). O teste novo de capacidade ausente e o de duplicação entre famílias foram validados depois da suíte completa; não se inventou novo total da suíte.

A implementação usa contribuições/plano de até 2.000 caracteres e pendências factuais, sem campo de hipóteses do analista; a documentação foi conciliada. Não foi criado example.ts adicional: o adaptador real é exercitado pelos testes com transporte simulado e há exemplos HTTP/CLI no quickstart.

As marcações acima atestam trabalho técnico verificado e não assinam H020-01/H020-02/H020-03. Nenhum commit, push ou publicação foi feito; alteração preexistente na feature 002 preservada.
