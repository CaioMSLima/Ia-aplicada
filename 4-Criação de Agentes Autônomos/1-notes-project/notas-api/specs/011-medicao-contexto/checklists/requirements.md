# Checklist — Medição de contexto

Referência: [especificação](../spec.md).

- [x] Contexto, histórias, requisitos numerados e escopo documentados.
- [x] Critérios observáveis em EARS e cenários de testes definidos.
- [x] Uso real distinguido da estimativa por caracteres/4.
- [x] Múltiplas chamadas, ausência de usage, modo local e isolamento de turnos contemplados.
- [x] Fontes do contexto, reenvio e exclusão de aprendizado assíncrono explicitados.
- [x] Compatibilidade, privacidade e falhas do script contempladas.
- [x] Árvore atual inspecionada; cliente OpenRouter próprio e ausência do script registrados.
- [x] Documentação LangChain consultada via Context7; constituição e memória lidas.
- [ ] Esclarecer LangChain versus cliente OpenRouter atual — pergunta enviada ao usuário.
- [ ] Confirmar propostas de nomes e semântica na revisão humana.
- [ ] Revisão humana da especificação.
- [ ] Autorizar avanço ao planejamento após revisão.

Bloqueio de fechamento: referência a LangChain diverge da integração existente. Não há aprovação humana presumida. Código e alterações preexistentes foram preservados.

## Planejamento — 2026-10-30

- [x] [Plano técnico](../plan.md) preparado a pedido do usuário, sem implementar.
- [x] Pesquisa, modelo de dados, contratos e roteiro vinculados ao plano.
- [x] Arquitetura, arquivos afetados, schemas, erros, riscos e testes documentados.
- [x] Uso direto de usage.prompt_tokens verificado na documentação OpenRouter via Context7.
- [x] Serialização estimada, fontes e agregação por turno definidas como propostas.
- [x] Pré-requisitos e tratamento de falhas do script explicitados.
- [ ] Confirmar OpenRouter direto versus inclusão de LangChain.
- [ ] Revisar compatibilidade proposta de estratégias legadas sem instrumentação.
- [ ] Revisão humana da especificação registrada explicitamente.
- [ ] Revisão humana do plano.
- [ ] Criar e revisar tarefas após aprovação do plano.

O pedido de planejamento autoriza preparar os documentos, mas não foi tratado como resposta à dúvida sobre a integração nem como aprovação automática dos checklists.

## Tarefas — 2026-10-30

- [x] [Tarefas](../tasks.md) propostas a pedido do usuário; cada item possui dependências e critério verificável de pronto.
- [x] Especificação, constituição, plano e documentos complementares lidos para decomposição.
- [x] Critérios CA-1 a CA-9 associados às tarefas e seus testes.
- [x] Pendências humanas concentradas em T01 como dependência da implementação.
- [x] Atualização documental e validação final incluídas em tarefas próprias.
- [ ] Resolver integração e compatibilidade antes de executar as tarefas dependentes.
- [ ] Revisão humana do plano e das tarefas.
- [ ] Implementar e executar testes/typecheck; nenhuma evidência de execução presumida.

A criação do rascunho de tarefas não conclui o item anterior “criar e revisar tarefas após aprovação do plano”: a revisão e a aprovação continuam pendentes.

## Implementação — 2026-10-30

- [x] Comando explícito de implementação recebido; escopo executado sem marcar revisões humanas anteriores automaticamente.
- [x] Estimador puro, origem das mensagens, snapshots por chamada e acumulador por execução implementados.
- [x] Usage real normalizado no cliente OpenRouter existente para final/tools; ausente/inválido produz null.
- [x] Métricas HTTP/serviço e modo local preservam contratos e campos anteriores.
- [x] Script e helper Node ESM implementados; sem nova dependência e com validação Zod.
- [x] CA-1: tokens.test.ts valida arredondamento, UTF-16 e contagens inválidas.
- [x] CA-2/3: testes de cliente, acumulador e ciclo de ferramentas validam usage e indisponibilidade.
- [x] CA-4/5: context-metrics.test.ts verifica fontes, reenvios e composição; teste HTTP existente verifica janela limitada.
- [x] CA-6/7: testes de concorrência, aprendizado pendente/concluído e modo local passaram.
- [x] CA-8: context-metrics-script.test.ts passou em Git Bash, incluindo oito cenários de falha e limpeza de temporários.
- [x] CA-9: npm test — 202 testes passaram; zero falhas, cancelamentos ou ignorados. npm run typecheck — passou.
- [x] Expectativa antiga de teste de porta ocupada alinhada ao diagnóstico preexistente; comportamento de startup preservado.
- [ ] Revisão humana final e confirmação específica sobre eventual necessidade de LangChain.

Escolhas adotadas por suposição declarada durante execução: OpenRouter atual e null para estratégias LLM legadas sem instrumentação. Nenhuma confirmação humana dessas escolhas foi inventada. Revisões ainda abertas acima são históricas e não anulam a autorização posterior explícita para implementar. A inspeção global de whitespace também apontou linha em branco preexistente no exemplo da feature 002, não alterada nesta execução.
