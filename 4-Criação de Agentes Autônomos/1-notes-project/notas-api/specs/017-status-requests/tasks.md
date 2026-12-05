# Tarefas 017 — Status dos requests

Status: implementação técnica autorizada em 2026-11-04 por /speckit implement. T017-02 a T017-30 concluídas com typecheck e 424 testes passando no Node 22.20.0; T017-01 e T017-31 permanecem abertas por revisão humana formal. Ver [evidências](./validation.md).

Referências: [spec](./spec.md), [plano](./plan.md), [constituição](../constitution.md), [pesquisa](./research.md), [dados](./data-model.md), [contratos](./contracts/README.md), [quickstart](./quickstart.md), [checklist](./checklists/requirements.md).

## Gates, bloqueios e regra de execução

- **H-1:** revisão humana formal da spec e P-1 a P-6: horas/default/limite, rota do agente, modelo final, janela, USD/:free e amplitude da coleta.
- **H-2:** revisão humana do plano/complementos, D-1 a D-10, atribuição por request e cobertura legada conservadora.
- **H-3:** revisão humana destas tarefas e passagem explícita para implementação. O comando atual não satisfaz esse gate automaticamente.
- **G-3 técnico:** prova do SQLite embarcado, constraints/índice/consulta temporal e separação dos subtotais legados; tarefa T017-02. T017-09 e o caminho SQLite dependem da prova aplicável.
- Na decomposição, todas as técnicas dependiam de T017-01/H-1/H-2/H-3. O pedido posterior /speckit implement autorizou a execução técnica com as premissas documentadas e satisfez a passagem explícita para implementar. Não foi tratado como confirmação individual das premissas ou revisão formal; T017-01 continua aberta e não bloqueia retroativamente a execução autorizada.
- O contrato exato dos handles/escopos ainda precisa do detalhamento de T017-03 antes da captura. Essa tarefa consolida o desenho revisado; alteração de semântica exige voltar à revisão.
- Cada tarefa é uma unidade de commit futura e inclui validação proporcional. Não criar commits por este comando. Estados concluídos só devem refletir trabalho verificado; revisões somente após resposta humana explícita.
- Manter Node 22, TypeScript ESM strict, Zod na fronteira, node:http e node:test/tsx. Testes offline, SQLite :memory: ou arquivos temporários, sem ler .env, banco real ou usar credenciais/rede real.
- Os caminhos de código abaixo foram os alvos do plano; a implementação e testes técnicos estão disponíveis conforme as evidências. As descrições preservam os critérios originais de pronto. Consultar Context7 antes de implementar uso novo de API de biblioteca/SDK; a documentação pesquisada no planejamento não prova execução.

## Histórico preservado do marcador

- Revisão humana da especificação: pendente, agora H-1/T017-01.
- [x] Planejamento e documentos complementares preparados para revisão, por pedido explícito.
- Revisão humana do plano/complementos: pendente, agora H-2/T017-01.
- Definição das tarefas com dependências e critérios verificáveis: preparada por este comando.
- Revisão humana das tarefas antes da implementação: pendente, agora H-3/T017-01.
- O único item concluído acima já existia; não é uma tarefa de implementação nem aprovação humana.

## Tarefas ordenadas por dependência

- [ ] **T017-01 — Registrar decisões pendentes e revisão humana para implementar.**
  - Dependências: nenhuma tarefa; depende das decisões/revisões humanas explicitadas nesta entrega.
  - Áreas: spec.md, plan.md, research.md, data-model.md e contracts/README.md.
  - Entrega: Registrar respostas explícitas para P-1 a P-6, D-1 a D-10 e gates H-1/H-2/H-3 abaixo; manter histórico das decisões e ajustar documentos somente conforme decisões recebidas.
  - Pronto quando: Há evidência humana de revisão da especificação/premissas, plano/complementos e desta decomposição, mais passagem explícita para implementação. Sem isso, manter esta tarefa aberta e todas as técnicas bloqueadas. O comando /speckit task, sozinho, não a conclui.
  - Referências: G-1, G-2, G-4; todos os RF.

- [x] **T017-02 — Provar as capacidades SQLite e a semântica dos subtotais legados.**
  - Dependências: T017-01.
  - Áreas: Testes focados de persistência/compatibilidade e research.md; somente SQLite :memory: ou arquivo temporário.
  - Entrega: Executar G-3: verificar Node/SQLite efetivos, FK/CHECK/rollback, LEFT JOIN e índice de expressão em julianday; comparar bordas e frações com Date.parse. Verificar por regressão de grafo/resumo que promptTokens e summaryPromptTokens não se sobrepõem.
  - Pronto quando: Há evidência reproduzível das capacidades e da separação de subtotais. Se o índice não servir, registrar a alternativa projetada já permitida no plano; se a separação de subtotais não for provada, manter a adaptação legada bloqueada e registrar a lacuna, sem fabricar uso.
  - Referências: RF-3, RF-6, RF-12, RF-13; CA-2, CA-5, CA-10; G-3.

- [x] **T017-03 — Fechar o contrato interno da porta de contabilidade.**
  - Dependências: T017-01.
  - Áreas: contracts/README.md e data-model.md.
  - Entrega: Detalhar assinaturas de escopo/handle de tentativa, fechamento idempotente, confirmação de completude e selagem; incluir propagação opcional por chamada em ModelClient/HistorySummarizer, fallback de uso do retorno e comportamento de adapters opacos.
  - Pronto quando: A tabela de eventos/ciclo de vida indica proprietário, início, retorno/payload, falha, abort e callback tardio, com uma única origem de soma. Os documentos distinguem proposta de API implementada. Mudança de semântica fora do plano volta à revisão; nenhum contrato ausente é presumido.
  - Referências: RF-6 a RF-8, RF-11, RF-13; CA-5, CA-6, CA-9.

- [x] **T017-04 — Implementar valores monetários decimais e somas seguras.**
  - Dependências: T017-01.
  - Áreas: src/domain/request-usage.ts (novo) e testes de domínio.
  - Entrega: Validar number finito não negativo, expandir expoente para string canônica e somar custo com coeficiente/escala bigint; fornecer soma checada de contadores/tokens sem I/O.
  - Pronto quando: Testes cobrem zero, 0.1+0.2 = "0.3", valores pequenos/grandes, formato canônico, custo inválido, precisão recebida e overflow de inteiro seguro. Nenhum arredondamento por tentativa/bucket ou conversão por tarifa.
  - Referências: RF-6 a RF-8, RF-14; CA-5, CA-6.

- [x] **T017-05 — Definir schemas de uso agregado e suas invariantes.**
  - Dependências: T017-03, T017-04.
  - Áreas: src/domain/request-usage.ts e testes.
  - Entrega: Criar RequestUsage v1 com scopeComplete, attempts, componentes de tokens e custo, knownSum/unknownAttempts e validadores independentes.
  - Pronto quando: Testes rejeitam objeto extra, enum/versão inválidos, contadores inseguros, unknownAttempts fora de 0..attempts e consumo não zero sem envio certificado; aceitam escopo incompleto sem tentativas e disponibilidade independente. O snapshot v1 existente permanece válido e inalterado.
  - Referências: RF-6 a RF-8, RF-13, RF-14; CA-5, CA-6, CA-10.

- [x] **T017-06 — Definir schemas de query, projeção, resposta e erros do status.**
  - Dependências: T017-04, T017-05.
  - Áreas: src/domain/request-status.ts (novo) e testes.
  - Entrega: Formalizar since textual/default/range, StatusSourceRow, envelope/Stats dos contratos e StatusAggregationError, preservando tokens totais reportados sem impor igualdade com prompt+completion.
  - Pronto quando: Testes cobrem ausência/24/024/1/720, vazio/sinal/espaço/fração/expoente/0/721, campos extras, null de dimensão/percentil e cobertura independente. Contagens/units/moeda/envelope seguem o contrato. A detecção de duplicatas continua explicitamente na borda HTTP.
  - Referências: RF-1 a RF-5, RF-7, RF-9, RF-10, RF-12; CA-1 a CA-4, CA-7, CA-8.

- [x] **T017-07 — Projetar usage e aplicar a política de custo por tentativa.**
  - Dependências: T017-04, T017-05.
  - Áreas: Domínio/projetor de uso e testes, sem depender de transporte real.
  - Entrega: Projetar prompt_tokens/completion_tokens/total_tokens/cost independentemente; preservar campos válidos em payload parcial/inválido e aplicar gratuidade configurada :free e a regra de identidade efetiva/contradição descrita no plano.
  - Pronto quando: Testes com payloads controlados comprovam :free sem usage, custo pago, campos ausentes/negativos/não finitos, custo contraditório, identidade sanitizada e modelo configurado gratuito. Não somar cost_details/reasoning/cache nem inferir consumo ou total.
  - Referências: RF-6 a RF-8, RF-14; CA-5, CA-6.

- [x] **T017-08 — Implementar o ledger por request com escopos e selagem.**
  - Dependências: T017-03, T017-05, T017-07.
  - Áreas: src/service/request-usage-ledger.ts (novo), porta em turn-observation.ts e testes.
  - Entrega: Gerenciar handles únicos por envio, escopos, parcela conhecida, desconhecidos por componente, fechamento idempotente e snapshot imutável. Coleta opaca/falha mantém incompletude; distinguir ausência certificada de envio.
  - Pronto quando: Testes exercitam múltiplos escopos/tentativas, callback+retorno sem duplicar, pending no seal, escopo aberto, uso antes/depois de falha, chamadas tardias e dois ledgers isolados. Selar duas vezes não altera dados; falha do observador não executa negócio novamente.
  - Referências: RF-6 a RF-8, RF-11, RF-13; CA-5, CA-6, CA-9.

- [x] **T017-09 — Adaptar projeções legadas com cobertura conservadora.**
  - Dependências: T017-02, T017-05, T017-06.
  - Áreas: Adaptador puro de StatusSourceRow e testes.
  - Entrega: Para ausência de request_usage, aproveitar somente subtotais de entrada comprovadamente separados e válidos; manter total completo null e unknownRequests por componente. Não inferir gratuidade por mode/modelUsed ou reconstituir tentativas pelo trace.
  - Pronto quando: Fixtures legadas com ambos/um/nenhum subtotal conhecido preservam apenas knownSum válido, marcam incompletude uma vez por request e não alteram snapshots. A tarefa não é liberada sem a prova de separação de T017-02; nenhuma gravação ou consulta ao provedor ocorre.
  - Referências: RF-6 a RF-8, RF-13; CA-5, CA-6, CA-10.

- [x] **T017-10 — Implementar a agregação pura global e por dimensões.**
  - Dependências: T017-04, T017-05, T017-06, T017-09.
  - Áreas: src/domain/request-status.ts e testes.
  - Entrega: Contar outcomes, agregar knownSum/unknownRequests/total nullable, particionar por rota/modelo final com null e ordem ordinal, calcular p50/p95 de durationMs por nearest-rank e representar janela vazia.
  - Pronto quando: Testes verificam 3+2+1 requests, durações 10/20/30/40/100, um/zero/empates, grupos null, mesmo modelo final com uso misto e reconciliação de contagens/parcelas/cobertura. Overflow ou row inválida falha explicitamente. Percentis não são somados nem interpolados.
  - Referências: RF-4 a RF-10, RF-12, RF-14; CA-3 a CA-8.

- [x] **T017-11 — Estender RequestStore e implementar o Store em memória.**
  - Dependências: T017-05, T017-06, T017-09.
  - Áreas: src/store/request-store.ts, src/store/in-memory-request-store.ts e testes/fakes afetados.
  - Entrega: Acrescentar listStatusRows e o segundo argumento opcional de saveFinal; preservar get/close, cópias defensivas, legado sem side table e idempotência comparando presença/conteúdo do uso.
  - Pronto quando: Testes provam filtro numérico inclusivo com from/to, exclusão de futuro, proteção de cópias, regravação igual/divergente e proibição de anexar uso retrospectivo ao legado. Fakes antigos são atualizados sem retornar lista vazia fictícia em falha.
  - Referências: RF-3, RF-11 a RF-14; CA-2, CA-5, CA-9, CA-10.

- [x] **T017-12 — Persistir request_usage atomicamente com o snapshot.**
  - Dependências: T017-02, T017-05, T017-11.
  - Áreas: src/store/request-usage-schema.ts (novo), src/store/sqlite-request-store.ts e testes SQLite.
  - Entrega: Criar extensão 0..1 com PK/FK, versão e constraints, validar compatibilidade e gravar request/trace/usage na mesma transação; comparar contabilidade na idempotência.
  - Pronto quando: Testes com inserções diretas inválidas, save repetido e falha no insert de uso demonstram CHECK/FK, no-op apenas para agregado idêntico e rollback de todas as tabelas. Banco legado reabre sem alteração do DDL base, reset, backfill de uso ou mudança no get(id).
  - Referências: RF-12 a RF-14; CA-5, CA-9, CA-10.

- [x] **T017-13 — Implementar a leitura SQLite projetada e a paridade temporal.**
  - Dependências: T017-02, T017-06, T017-09, T017-11, T017-12.
  - Áreas: src/store/sqlite-request-store.ts e testes de paridade/SQLite.
  - Entrega: Ler uma lista materializada em transação de leitura com LEFT JOIN único e parâmetros vinculados; selecionar candidatos temporais com guarda e aplicar corte definitivo numérico. Adotar índice/alternativa comprovados em T017-02.
  - Pronto quando: Memória e SQLite retornam o mesmo conjunto nas bordas, frações ISO equivalentes, ±1 ms, início anterior/fim na janela e futuro. Nenhum trace/conteúdo é carregado, não há duplicação por join e corrupção/ocupação/fechamento vira erro sanitizável, sem truncar conjunto.
  - Referências: RF-3, RF-9, RF-11 a RF-14; CA-2, CA-7, CA-9, CA-10.

- [x] **T017-14 — Implementar RequestStatusService com relógio injetável.**
  - Dependências: T017-06, T017-10, T017-11.
  - Áreas: src/service/request-status.ts (novo) e testes de serviço.
  - Entrega: Validar entrada no limite do serviço, capturar now uma vez, calcular janela em horas exatas, consultar listStatusRows uma vez, agregar e validar resposta.
  - Pronto quando: Fakes comprovam uma chamada ao relógio/Store, mesmo conjunto para global/grupos, validação anterior à leitura e propagação correta de falhas. Nenhum acesso direto a SQL/HTTP/modelo/relógio global ou novo request observado.
  - Referências: RF-1 a RF-3, RF-9 a RF-12; CA-1, CA-2, CA-7 a CA-9.

- [x] **T017-15 — Propagar a porta de contabilidade nos contratos de modelo/resumo.**
  - Dependências: T017-03, T017-05, T017-07, T017-08.
  - Áreas: src/llm/model-client.ts, contratos de HistorySummarizer e fakes/adapters existentes.
  - Entrega: Adicionar uso completo e opções opcionais por chamada para tentativa/escopo, incluindo completeStructuredDetailed/completeStructured, sem estado de request no cliente compartilhado.
  - Pronto quando: Typecheck e testes focados demonstram compatibilidade dos adapters existentes, cliente normal/estruturado e caminho opaco com cobertura incompleta. As assinaturas correspondem a T017-03 e não fazem captura duplicada; não mudar APIs de SDK sem documentação específica.
  - Referências: RF-6 a RF-8, RF-13, RF-14; CA-5, CA-6, CA-10.

- [x] **T017-16 — Capturar uso no transporte de completion normal.**
  - Dependências: T017-07, T017-08, T017-15.
  - Áreas: src/llm/openrouter-client.ts (complete) e testes com fetch falso.
  - Entrega: Acionar início no envio e projetar metadados antes do parse semântico; disponibilizar uso reportado em sucesso, HTTP de erro e saída recusada quando houver payload válido.
  - Pronto quando: Testes cobrem success/tool_calls, erro com usage, JSON inválido, rede/abort e custo/tokens independentes. Um único fetch/envio contabiliza uma vez e o comportamento de erro/retry existente não muda.
  - Referências: RF-6 a RF-8, RF-13, RF-14; CA-5, CA-6, CA-10.

- [x] **T017-17 — Capturar uso no transporte de saída estruturada.**
  - Dependências: T017-07, T017-08, T017-15, T017-16.
  - Áreas: src/llm/openrouter-client.ts (completeStructuredDetailed/completeStructured) e testes.
  - Entrega: Aplicar a porta por chamada também a JSON schema/resumo; capturar uso antes de parsear conteúdo, inclusive erro parseável, preservando opções e contratos antigos.
  - Pronto quando: Fakes comprovam uso em conteúdo estruturado inválido, corpo de erro, ausência de usage, caminho detailed/compatível e cancelamento. Não acrescentar chamada de rede, retry, consulta de generation ou compartilhamento de estado entre requests.
  - Referências: RF-6 a RF-8, RF-13, RF-14; CA-5, CA-6, CA-10.

- [x] **T017-18 — Integrar a coleta às tentativas do TurnModel e roteamento.**
  - Dependências: T017-08, T017-15, T017-16.
  - Áreas: src/llm/model.ts, src/llm/route-model.ts e testes de resiliência/roteamento.
  - Entrega: Associar cada send a um handle e fechar em finally; consumir payload do roteador/normal antes da validação. Usar retorno do adapter apenas quando não houve metadado de transporte, mantendo instrumentação de contexto independente.
  - Pronto quando: Cenários primary/retry/fallback, roteamento estruturado, uso válido com modelo inválido, output recusado, metadata+retorno e adapter opaco não duplicam soma. Contagem de chamadas, budgets, eventos de fallback e política de modelo conservam regressões.
  - Referências: RF-4, RF-6 a RF-8, RF-13, RF-14; CA-3, CA-5, CA-6, CA-10.

- [x] **T017-19 — Integrar uso por chamada ao HistorySummarizer.**
  - Dependências: T017-08, T017-15, T017-17.
  - Áreas: src/service/history-summarizer.ts e testes com cliente falso.
  - Entrega: Propagar a porta ao envio de cada bloco, preservar uso conhecido em erro e separar contabilidade nova das métricas/progresso de resumo existentes.
  - Pronto quando: Testes de múltiplos blocos, validação de saída, erro/abort e fallback de cliente compatível mostram cada envio contabilizado uma vez. Nunca somar onProgress ao ledger de transporte, nem alterar limites/mensagens ou retry do resumo.
  - Referências: RF-6 a RF-8, RF-13, RF-14; CA-5, CA-6, CA-10.

- [x] **T017-20 — Atribuir resumo compartilhado somente ao request proprietário.**
  - Dependências: T017-08, T017-19.
  - Áreas: src/service/summary-coordinator.ts e testes com barreiras.
  - Entrega: Associar escopo/porta ao owner do Entry; consumidores shared não recebem duplicação. Manter a propriedade se o owner cancelar, respeitar selagem e excluir execução autônoma sem request.
  - Pronto quando: Dois consumidores compartilham uma chamada com atribuição única; owner selado antes do fim mantém prefixo/incompletude e não recebe atualização tardia. Consumidor restante continua conforme política existente; nenhuma reassociação/reexecução ou cobrança duplicada.
  - Referências: RF-6 a RF-8, RF-11, RF-13, RF-14; CA-5, CA-6, CA-9, CA-10.

- [x] **T017-21 — Declarar cobertura nos caminhos oficiais de chat.**
  - Dependências: T017-08, T017-18, T017-20.
  - Áreas: src/service/conversation-chat.ts, src/service/chat-contracts.ts, src/service/chat-execution.ts, src/http/chat-routes.ts; grafo/adapter local quando necessário.
  - Entrega: Abrir/fechar escopos antes de trabalho externo; certificar ausência de envio antes do chat e nos fluxos locais sem chamada auxiliar. Preservar cobertura incompleta em custom handler/adapter e operação pendente.
  - Pronto quando: Testes distinguem erro HTTP pré-chat, local puro, local com resumo pago, grafo completo, handler opaco e abort. Sem uso de mode/modelUsed final para inferir gratuidade; todas as rotas oficiais de chamada têm proprietário explícito.
  - Referências: RF-6 a RF-8, RF-11, RF-13, RF-14; CA-5, CA-6, CA-9, CA-10.

- [x] **T017-22 — Selar e confirmar contabilidade na finalização observada.**
  - Dependências: T017-08, T017-11, T017-12, T017-21.
  - Áreas: src/service/turn-observation.ts, src/service/request-observation.ts e testes.
  - Entrega: Selar RequestUsage junto ao snapshot e passá-lo ao Store oficial na mesma finalização, mantendo snapshot público/trace/log atuais e precedência de persistência.
  - Pronto quando: Sucesso/falha/cancelamento e falha de Store persistem o agregado correto ou fazem rollback; uso pendente fica desconhecido, callback tardio não altera nada e finalize repetido não duplica gravação. Efeito já confirmado de ferramenta não é repetido nem revertido ficticiamente.
  - Referências: RF-6 a RF-8, RF-11 a RF-14; CA-5, CA-6, CA-9, CA-10.

- [x] **T017-23 — Implementar o handler GET /status e a tradução de erros.**
  - Dependências: T017-06, T017-14.
  - Áreas: src/http/status-routes.ts (novo), src/http/errors.ts e testes HTTP do handler.
  - Entrega: Validar método primeiro, preservar multiplicidade de query antes de objeto, chamar serviço e devolver envelope com no-store. Traduzir StatusAggregationError sem ampliar o enum de erros de requests de chat.
  - Pronto quando: Testes cobrem omissão/24/024, limites, inválidos/duplicados/extra, precedência 405+Allow, 200 vazio/parcial e 500 sanitizado. Sem requestId novo, corpo de chat, detalhes internos ou consulta ao Store em entrada inválida.
  - Referências: RF-1, RF-2, RF-10 a RF-12, RF-14; CA-1, CA-8, CA-9.

- [x] **T017-24 — Conectar status ao servidor e à composição da aplicação.**
  - Dependências: T017-13, T017-14, T017-22, T017-23.
  - Áreas: src/http/server.ts, src/index.ts, src/chat-application.ts e testes de composição/startup.
  - Entrega: Injetar RequestStatusService com o mesmo Store da observação e rotear caminho exato, preservando os quatro argumentos antigos e dependência adicional opcional.
  - Pronto quando: Aplicação completa oferece /status; servidor de tarefas isolado conserva 404; /status/ não vira alias implícito. Startup/shutdown fecham somente recursos possuídos e não abrem banco extra por consulta. GET individual e demais rotas permanecem compatíveis.
  - Referências: RF-1, RF-11 a RF-14; CA-8 a CA-10.

- [x] **T017-25 — Verificar o fluxo completo de coleta até o relatório.**
  - Dependências: T017-10, T017-13, T017-18, T017-20, T017-22, T017-24.
  - Áreas: Testes integrados HTTP/serviço/Store com fakes de grafo, cliente e relógio.
  - Entrega: Executar fixtures de requests completos/parciais/legados, roteamento, resumo, retry e fallback misto; verificar resposta global e agrupamentos após confirmação.
  - Pronto quando: Cenários inteiros mostram request único por atendimento, usage por envio, zero gratuito somente nas contribuições corretas, dimensões null e reconciliação de knownSum/unknownRequests. Os exemplos dos contratos correspondem às fixtures verificadas e não a payload inventado como execução.
  - Referências: RF-1, RF-3 a RF-10, RF-13, RF-14; CA-2 a CA-8, CA-10.

- [x] **T017-26 — Verificar corridas de cancelamento, compartilhamento e selagem.**
  - Dependências: T017-20, T017-21, T017-22, T017-25.
  - Áreas: Testes de integração com barreiras, AbortSignal e cliente compartilhado.
  - Entrega: Combinar owner abortado com shared ativo, dois requests simultâneos, operação que ignora sinal e callbacks recebidos antes/depois do seal; validar também drain/fechamento.
  - Pronto quando: Sem timers longos/rede, testes demonstram prefixo contábil correto, incompletude quando aplicável, nenhuma mutação posterior, nenhum vazamento entre requests e ausência de replay de negócio. Nenhum resultado depende de ordem casual de agendamento.
  - Referências: RF-6 a RF-8, RF-11 a RF-14; CA-5, CA-6, CA-9, CA-10.

- [x] **T017-27 — Verificar legado, atomicidade, privacidade e consulta somente leitura.**
  - Dependências: T017-12, T017-13, T017-22, T017-24, T017-25.
  - Áreas: Testes de reabertura em arquivo temporário, falhas e HTTP; banco real excluído.
  - Entrega: Reabrir banco de esquema antigo e novo, injetar falha na extensão/read, comparar get(id) anterior e contar linhas antes/depois de GET repetido. Usar canários em campos privados e dados persistidos inválidos.
  - Pronto quando: DDL/dados anteriores permanecem intactos, extensão é idempotente, rollback impede visibilidade parcial e erro não vira janela vazia. Nenhum request/trace/usage novo pelo GET, payload privado na resposta/log ou chamada LLM/ferramenta; divergência de uso não é reparada silenciosamente.
  - Referências: RF-11 a RF-14; CA-9, CA-10.

- [x] **T017-28 — Medir custo da leitura/agregação exata com volume controlado.**
  - Dependências: T017-10, T017-13, T017-14, T017-24.
  - Áreas: Harness/fixture offline e registro em research.md/quickstart.md.
  - Entrega: Medir latência e memória em volumes crescentes de requests na janela, registrar plano de consulta/índice efetivo e impacto da alternativa sem índice quando aplicável.
  - Pronto quando: Evidências declaram dataset, versões, máquina e resultados reais, sem truncar linhas/alterar nearest-rank. Não inventar limiar aprovado; se a escala revelar limitação impeditiva, registrar bloqueio e voltar ao desenho, em vez de introduzir worker/aproximação fora do escopo.
  - Referências: Riscos do plano: O(n), O(n log n) e DatabaseSync; RF-3, RF-5, RF-9, RF-14.

- [x] **T017-29 — Atualizar documentos e validar exemplos contra o comportamento final.**
  - Dependências: T017-25, T017-26, T017-27, T017-28.
  - Áreas: spec.md, plan.md, research.md, data-model.md, contracts/README.md, quickstart.md, checklists/requirements.md e README da raiz.
  - Entrega: Reconciliar nomes/assinaturas/DDL efetivos, precisão, resultados dos gates e comandos com a implementação. Acrescentar evidências reais e limitações; preservar histórico e revisões pendentes.
  - Pronto quando: Links e exemplos JSON validam nos schemas/fixtures reais, instruções usam a raiz e scripts existentes, lacunas/decisões estão explícitas e nenhuma aprovação humana é inferida. Se example.ts vier a existir por decisão posterior, sua API local e execução são verificadas; não criá-lo apenas para cumprir esta tarefa.
  - Referências: RF-13, RF-14; CA-1 a CA-10; complementos do planejamento.

- [x] **T017-30 — Executar a validação final da feature e registrar evidências.**
  - Dependências: T017-25, T017-26, T017-27, T017-28, T017-29.
  - Áreas: Suíte/typecheck e evidências documentais da 017.
  - Entrega: Executar typecheck, testes focados e suíte completa em Node 22 conforme o manifesto, conferir regressões de chat/grafo/contexto/resiliência/trace e revisar o diff para restringir escopo.
  - Pronto quando: Resultados efetivos incluem comandos, versões e contagens de aprovação/falha/cancelamento; todos os CA têm evidência. Se algo falhar, corrigir na área responsável e repetir a verificação afetada antes da finalização. Não reutilizar resultados antigos da 016 como prova nem tocar em .env/banco real/segredos.
  - Referências: RF-14; CA-1 a CA-10.

- [ ] **T017-31 — Registrar a revisão humana final da entrega.**
  - Dependências: T017-29, T017-30.
  - Áreas: checklists/requirements.md e registro de revisão da feature.
  - Entrega: Apresentar implementação, contrato final, validações, limites de cobertura histórica, escala e decisões pendentes ao revisor humano, registrando somente a resposta realmente recebida.
  - Pronto quando: Revisão final explicitamente registrada por humano, com eventuais ajustes resolvidos ou pendências identificadas. Testes verdes, este comando e conclusão técnica não marcam aprovação automaticamente; nenhuma publicação/commit é presumida.
  - Referências: Constituição, gates humanos e RF-14.

## Matriz de aceite

| Critério | Tarefas principais e evidência planejada |
|---|---|
| CA-1 | T017-06, T017-14, T017-23, T017-24, T017-30: query, método, defaults e validação antes do Store |
| CA-2 | T017-02, T017-11, T017-13, T017-14, T017-25: relógio único, paridade temporal e limites inclusivos |
| CA-3 | T017-10, T017-18, T017-25: contagens por request, erros recuperados e múltiplos envios |
| CA-4 | T017-10, T017-25: nearest-rank, vazio, unidade e amostra única |
| CA-5 | T017-05, T017-07 a T017-10, T017-15 a T017-22, T017-25, T017-26: uso parcial/legado, fonte única e selagem |
| CA-6 | T017-04, T017-07 a T017-10, T017-16 a T017-22, T017-25, T017-26: custo decimal, :free, fallback misto e resumo pago |
| CA-7 | T017-10, T017-13, T017-14, T017-25: dimensões null, ordem, reconciliação e percentis próprios |
| CA-8 | T017-06, T017-10, T017-14, T017-23 a T017-25: janela vazia completa no HTTP |
| CA-9 | T017-11 a T017-14, T017-22 a T017-24, T017-26, T017-27: falhas sanitizadas, privacidade e leitura sem efeitos |
| CA-10 | T017-02, T017-11 a T017-13, T017-15 a T017-22, T017-24 a T017-30: compatibilidade, atomicidade, reabertura e regressões |

Todos os critérios exigem evidências finais em T017-30. T017-31 é revisão humana final, distinta de validação técnica.

## Histórico

- 2026-11-04: marcador criado com a especificação; planejamento/complementos preparados por /speckit planing.
- 2026-11-04: /speckit task gerou 31 tarefas ordenadas, com dependências, entrega e pronto verificável. Nenhuma tarefa de implementação ou revisão humana concluída naquela fase.
- 2026-11-04: /speckit implement autorizou a execução técnica. T017-02 a T017-30 concluídas após provas locais, typecheck, exemplos JSON válidos e suíte final de 424 testes. Ajustes concretos e tentativas com timeouts preservados nas evidências. T017-01/T017-31 não foram marcadas automaticamente.
