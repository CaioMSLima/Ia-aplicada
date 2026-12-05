# Feature 017 — Status agregado dos requests

Status: implementação técnica autorizada por /speckit implement em 2026-11-04, após especificação, planejamento e tarefas. P-1 a P-6 foram usadas como premissas operacionais; revisão humana formal e confirmação individual permanecem pendentes. Ver [evidências](./validation.md).
Referências: [constituição](../constitution.md), [observabilidade existente](../016-trace-persistido-logs-json/spec.md), [plano para revisão](./plan.md), [tarefas para revisão](./tasks.md), [checklist](./checklists/requirements.md).

## 1. Contexto e problema

Pedido: “Cria GET /status?since=24 sobre requests: total, error, tokens, custo (:free-0), p50/p95, por rota e modelo”.

A feature 016 persiste snapshots finais de atendimentos HTTP de chat em requests e permite consulta individual. Falta uma visão agregada para avaliar volume, falhas, consumo e latência em uma janela recente, sem executar um novo atendimento.

Inspeção do comportamento atual: há startedAt, finishedAt, durationMs, outcome, métricas parciais, route e modelUsed. O modelo final fica null nas falhas. O uso persistido contém promptTokens e summaryPromptTokens; não contém contagem de saída/total nem custo monetário. Esses campos não podem ser tratados como informação de faturamento completa. RequestStore oferece gravação e consulta por ID, sem consulta temporal. Esta especificação registra requisitos, sem escolher consultas, migração ou APIs de implementação.

## 2. Histórias de usuário

- Como operador, quero consultar as últimas 24 horas para enxergar total de atendimentos, erros e latência.
- Como operador, quero comparar métricas por rota e modelo final para identificar concentrações de falhas e demora.
- Como responsável pelo consumo, quero consultar tokens e custo com indicação de disponibilidade para distinguir uso desconhecido de consumo zero e reconhecer modelos gratuitos.

## 3. Premissas propostas para revisão

- P-1: since é uma quantidade inteira positiva de horas, padrão 24 e limite 720 (30 dias). O limite é uma proposta operacional, não uma preferência confirmada.
- P-2: “rota” significa a estratégia do agente (react, planExecute ou reflect), conforme a métrica existente; não significa o caminho HTTP.
- P-3: agrupar por modelo significa o modelUsed final do request. O grupo reúne métricas do atendimento completo e não representa faturamento isolado desse modelo quando há fallback ou múltiplos modelos.
- P-4: a janela usa o instante de finalização do request. Requisições iniciadas antes da janela e finalizadas nela participam.
- P-5: custo é expresso em USD; um identificador de modelo terminado exatamente em :free tem custo zero. Modelos locais sem chamada externa também têm custo zero; isso não permite zerar custo de chamadas pagas ou desconhecidas.
- P-6: tokens significa uso de entrada, saída e total reportado pelo provedor, com cobertura explícita. Dados históricos insuficientes permanecem desconhecidos. Contagens estimadas de contexto não são tokens faturados.

Estas escolhas precisam de revisão humana; nenhuma aprovação foi presumida.

## 4. Requisitos funcionais

- **RF-1 — Consulta:** oferecer GET /status e GET /status?since=24, com HTTP 200 e resumo global, agrupamentos por rota e por modelo final, horário de referência e limites da janela. Consultar somente snapshots finais confirmados em requests, incluindo sucesso, falha e cancelamento. Não incluir chamadas a outros endpoints/CLI que não geram esses registros.
- **RF-2 — Validação:** validar a entrada externa com Zod. Aceitar since somente como inteiro decimal entre 1 e 720, sem sinal ou espaços. Rejeitar valor vazio, fração, zero, negativo, notação exponencial, duplicação de since e parâmetros desconhecidos com 400 e código INVALID_QUERY. Método diferente de GET retorna 405 e Allow: GET.
- **RF-3 — Janela:** capturar um único instante de referência por consulta; considerar finishedAt entre referência menos since horas e referência, inclusive em ambas as pontas. Excluir registros anteriores, futuros ou ainda em execução. Todos os grupos usam a mesma janela e visão consistente dos dados.
- **RF-4 — Contagens:** total conta cada request uma vez; error conta somente outcome failed, independentemente de o HTTP preparado ser 4xx ou 5xx. Expor também succeeded e cancelled, com total = succeeded + error + cancelled. Sucesso após retry/fallback continua sendo um único sucesso; erro de ferramenta recuperado não torna o request uma falha.
- **RF-5 — Latência:** p50 e p95 representam durationMs do request completo, em milissegundos, incluindo falhas e cancelamentos. Ordenar as durações e selecionar o elemento de posição ceil(p × n), com posições iniciadas em 1 e p igual a 0,50 ou 0,95. Para zero amostras, retornar null; para uma amostra, ambos os percentis são essa duração.
- **RF-6 — Tokens:** apresentar consumo de entrada, saída e total conhecido na janela e sua cobertura. Contabilizar uma vez o uso reportado das chamadas pertencentes a cada atendimento, inclusive roteamento, resumo, retries e fallback, quando disponível. Não somar duas vezes uso já incluído no acumulado do turno; não inferir tokens de saída, uso de tentativas sem resposta ou total a partir de estimativas de contexto. A disponibilidade de cada componente é independente.
- **RF-7 — Dados incompletos:** para cada componente de tokens e para custo, distinguir soma conhecida de total completo. Se houver contribuição desconhecida, o total completo é null; a soma conhecida e a quantidade de requests com informação incompleta continuam disponíveis. Zero só representa consumo conhecido como zero. Requests históricos sem esses dados continuam consultáveis, com disponibilidade parcial explícita. A representação exata será definida no contrato do planejamento.
- **RF-8 — Custo:** apresentar moeda USD e custo reportado/conhecido, com a mesma regra de cobertura. Aplicar custo zero às chamadas de modelos cujo identificador termine exatamente em :free, mesmo quando o provedor omitir custo. Um request é inteiramente gratuito somente quando todas as chamadas externas são conhecidas como gratuitas, ou se não houve chamada externa. O modelo final gratuito não zera tentativas anteriores pagas/desconhecidas. Não inventar preço, converter tokens por tarifa suposta ou buscar tabelas de preço/rede durante o GET.
- **RF-9 — Agrupamentos:** fornecer grupos separados por route e por modelUsed final, cada um com as mesmas contagens, tokens, custo e percentis do resumo global. Cada request pertence a exatamente um grupo de cada dimensão. Usar grupo de chave null para dimensão ausente, sanitizada ou indisponível; não perder falhas anteriores ao roteamento nem atribuir modelo vencedor fictício às falhas. Ordenar grupos de maneira determinística, com chave null por último. Somas das contagens e das contribuições conhecidas de cada dimensão devem reconciliar com o global; percentis são recalculados por grupo e não são somados.
- **RF-10 — Janela vazia:** retornar HTTP 200, contagens zero, consumo/custo conhecidos zero, cobertura completa para o conjunto vazio, p50/p95 null e listas de grupos vazias.
- **RF-11 — Somente leitura e privacidade:** GET /status não executa modelo, ferramenta, resumo, recall ou aprendizado; não cria conversa, request ou trace e não altera dados existentes. A resposta contém agregados e identificadores técnicos já permitidos, sem mensagens, payloads de trace, userId, conversationId, requestId individuais ou credenciais. Preservar a fronteira local atual.
- **RF-12 — Erros e consistência:** falha de leitura não pode parecer janela vazia; responder 500 sanitizado conforme a convenção de erros de domínio na borda, sem SQL, stack ou caminho interno. A consulta não pode mostrar parte de um snapshot ou grupos calculados sobre conjuntos diferentes.
- **RF-13 — Compatibilidade:** preservar dados e consulta individual da feature 016, sem reset do banco. Se for necessário ampliar a coleta para satisfazer RF-6/RF-8, planejar explicitamente evolução compatível dos registros, uso de dados desconhecidos em snapshots antigos e tratamento de chamadas parciais, sem reconstrução fictícia de histórico nem replay de chat. O resumo deve continuar disponível após reabrir o banco.
- **RF-14 — Verificação:** toda lógica nova deve possuir testes offline de domínio, serviço, Store em memória/SQLite e HTTP, com relógio e modelos controlados; incluir filtros temporais, dados parciais, custo gratuito, fallback misto, percentis, grupos, erros e reabertura. Typecheck e testes devem passar, sem dependência de credenciais/rede real ou leitura de .env.

## 5. Critérios de aceite em EARS

- **CA-1 (RF-1 a RF-3):** Quando since for omitido ou valer 24, o sistema deve consultar a mesma janela de 24 horas para um relógio fixo; quando a entrada violar RF-2, deve responder 400, e para outro método, 405 com Allow: GET.
- **CA-2 (RF-3, RF-12):** Quando houver registros nos dois limites, antes da janela, no futuro e em execução, o sistema deve incluir somente os finalizados nos limites ou entre eles, usando o mesmo conjunto para todos os agregados.
- **CA-3 (RF-4):** Quando houver 3 sucessos, 2 falhas e 1 cancelamento na janela, o sistema deve retornar total 6, error 2, succeeded 3 e cancelled 1, sem contar tentativas como requests separados.
- **CA-4 (RF-5):** Quando as durações forem 10, 20, 30, 40 e 100 ms, o sistema deve retornar p50 30 e p95 100; quando houver apenas uma duração, deve retornar esse valor em ambos.
- **CA-5 (RF-6, RF-7, RF-13):** Quando houver uso completo, uso parcial e snapshot antigo sem uso, o sistema deve somar apenas contribuições conhecidas, informar cobertura incompleta, manter o total completo null e não duplicar resumo/retry nem estimar consumo ausente.
- **CA-6 (RF-8):** Quando todas as chamadas forem de modelos :free ou o request não fizer chamadas externas, o sistema deve atribuir custo zero; quando houver fallback de chamada paga/desconhecida para modelo :free, deve preservar o custo conhecido e a incompletude aplicável.
- **CA-7 (RF-9):** Quando houver múltiplas rotas, modelos e dimensões null, o sistema deve retornar todos os grupos determinísticos, fazer suas contagens/somas conhecidas reconciliarem com o global em cada dimensão e calcular os percentis sobre as durações de cada grupo.
- **CA-8 (RF-10):** Quando nenhum registro finalizado pertencer à janela, o sistema deve retornar 200 com os valores vazios definidos, sem grupo fictício.
- **CA-9 (RF-11, RF-12):** Quando o endpoint for consultado repetidamente ou a leitura falhar, o sistema deve preservar o número de requests/traces, não chamar modelo/ferramenta e, na falha, responder 500 sanitizado em vez de estatísticas zero.
- **CA-10 (RF-13, RF-14):** Quando a implementação for validada e o banco reaberto, o sistema deve manter registros antigos, consulta individual e agregados corretos, com testes e typecheck passando.

## 6. Fora de escopo

- Dashboard, exportação, paginação, filtros adicionais, série temporal, streaming e auditoria de todos os endpoints.
- Status/healthcheck de provedores: este endpoint mede requests persistidos.
- Tarifas externas, cálculo de preço por tabela de modelos, conversão cambial ou conciliação de fatura.
- Relatório de faturamento por modelo de cada tentativa; o agrupamento proposto usa o modelo final do atendimento.
- Alterar estratégias, budgets, retries, fallback, resposta de chat, autorização ou políticas pendentes da feature 016.
- Migração destrutiva, expurgo, coleta retroativa de dados ausentes ou publicação remota.
- Código de aplicação, decisões de SQL/índices/migração ou execução de testes de implementação nesta fase.

## 7. Questões em aberto e passagem de fase

- Revisar P-1 a P-6, especialmente rota do agente versus rota HTTP, limite 720 horas, modelo final e amplitude da coleta de tokens/custo.
- O histórico existente não atende uso total/custo completos. O planejamento deve definir como obter e persistir os dados novos por chamada e conservar a indisponibilidade histórica, sem atribuir consumo pago desconhecido a zero.
- Fechar no planejamento o envelope JSON, nomes/unidades/cobertura dos campos, precisão monetária, evolução compatível do schema e tradução de erros, com testes verificáveis para dados parciais e fallback.
- Revisão humana formal da especificação pendente. O pedido posterior /speckit planing autorizou preparar o [planejamento](./plan.md) e seus complementos, sem marcar confirmação individual de P-1 a P-6. O pedido posterior /speckit task autorizou a decomposição em 31 [tarefas para revisão](./tasks.md), sem marcar aprovação humana. O pedido posterior /speckit implement autorizou a execução técnica; revisões formais permanecem pendentes.

Histórico: 2026-11-04 — pedido registrado e registros/rotas/métricas existentes inspecionados; criada a feature 017 em fase de especificação. Depois, /speckit planing foi interpretado como autorização para elaborar o plano da 017 e quatro complementos; /speckit task produziu 31 tarefas com dependências e critérios verificáveis. Depois, /speckit implement autorizou executar a feature. Revisões humanas não são inferidas dessa execução; resultados e limites reais constam nas [evidências](./validation.md).
