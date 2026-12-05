# Tarefas 015 — Resiliência de modelo

Data: 2026-11-01.
Status: implementação autorizada por /speckit.implement e validada em 2026-11-01. T015-02 a T015-24 concluídas (23 tarefas técnicas); T015-01 permanece pendente quanto à manifestação humana sobre Q-1/revisões. Alcance P-1; ver [evidências](./validation.md).

Referências: [especificação](./spec.md), [plano](./plan.md), [pesquisa](./research.md), [modelo de dados](./data-model.md), [contratos](./contracts/README.md), [guia de validação](./quickstart.md), [checklist](./checklists/requirements.md), [constituição](../constitution.md).

## Condições, dependências e conclusão

Cada tarefa é uma entrega prevista para um commit, com testes da lógica alterada no mesmo commit. Os testes de integração posteriores acrescentam cobertura entre componentes; não adiam os testes unitários. Manter Node 22, ESM strict, node:test/tsx, Zod nas fronteiras e domínio sem I/O.

- **Q-1/P-1:** a pergunta de alcance segue sem resposta. A lista assume roteador e três estratégias, incluindo planExecute/executarPlano e reflect/revisar; resumo, aprendizado, embeddings e HTTP de ferramentas ficam fora da política. Não registrar confirmação pelo usuário.
- **H-1:** revisão humana da spec/premissas e do plano permanece pendente. A tarefa T015-01 registra esse fechamento quando houver manifestação humana.
- **H-2:** revisão humana desta lista permanece pendente; criar tarefas não a satisfaz.
- **A-1 satisfeita:** /speckit.implement autorizou executar as tarefas técnicas sob P-1. Essa autorização expressa substituiu a espera operacional por T015-01/H-1/H-2 para implementar, sem marcar revisões humanas ou inventar resposta a Q-1.
- **V-1 satisfeita:** T015-02 comprovou a extensão pública por typecheck e testes com relógio fake, antes da integração; sem imports privados ou timer padrão sobreposto.
- **V-2 satisfeita de forma conservadora:** T015-03 consolidou status e campos documentados/fixtures; não houve código inequívoco de capacidade/modelo para 400/404, que permanecem terminais. Motivos específicos ficam reservados sem heurística; identidade vem do payload HTTP validado. Ver pesquisa/validação.

As dependências originais por ID são preservadas abaixo para rastrear a sequência. A-1 autorizou a execução técnica enquanto H-1/H-2/T015-01 continuam pendentes; V-1/V-2 foram resolvidos antes dos dependentes. Nenhuma revisão foi marcada por inferência, branch ou commit criado. Caminhos novos indicados em código são propostas; links apontam para arquivos/pastas já existentes.

## Fechamento e fundações

- [ ] T015-01 — Consolidar alcance e registrar as revisões anteriores.
  Dependências: resposta humana a Q-1 e H-1; bloqueada enquanto essas manifestações não existirem.
  Entrega: atualizar [spec](./spec.md), [plano](./plan.md), [pesquisa](./research.md) e esta lista com alcance confirmado ou mudança expressa, mantendo histórico de P-1 e origem da decisão.
  Pronto: alcance e revisões têm registro factual, sem marcar aprovação automaticamente; se mudarem, dependências/tarefas e contratos afetados são revistos antes da implementação. Nenhum resumo/aprendizado entra no escopo por suposição.

- [x] T015-02 — Comprovar a extensão tipada de retry com o core instalado.
  Dependências: T015-01, H-2 e A-1; gate V-1.
  Entrega: teste de caracterização e adaptador mínimo reutilizável em [src/llm/](../../src/llm/), usando a superfície de extensão proposta na [pesquisa](./research.md), com relógio fake.
  Pronto: typecheck e testes offline comprovam withRetry → withFallbacks, no máximo duas primárias, uma reserva, espera única de 500 ms sem jitter, cancelamento sem novo envio/timer residual e comportamento do primeiro erro do core. Sem loop padrão sobreposto, batch/stream, imports internos, alteração em node_modules ou pacote novo. Registrar evidência de V-1; se inviável, revisar plano em vez de avançar.

- [x] T015-03 — Fixar a evidência dos códigos de falha e da identidade de resposta.
  Dependências: T015-01, H-2 e A-1; gate V-2.
  Entrega: consultar documentação atual via Context7 e fonte oficial do provedor quando necessário; complementar [pesquisa](./research.md) e [contratos](./contracts/README.md) com tabela explícita de status/códigos reconhecidos, origem dos campos model/response_metadata e fixtures sanitizadas de transporte.
  Pronto: evidência distingue erro específico de modelo/capacidade de 400/404 genérico, quota permanente de 429 transitório e ID efetivo de ID configurado. Fixtures não contêm segredo/prompt real. Código sem evidência permanece terminal; se faltar evidência para uma categoria exigida, registrar a lacuna e revisar a decisão antes dos dependentes, sem inventar código ou analisar texto livre.

- [x] T015-04 — Introduzir o domínio de resiliência e a classificação pura.
  Dependências: T015-02 e T015-03.
  Entrega: novo `src/domain/model-resilience.ts` e integração com [llm.ts](../../src/domain/llm.ts): schemas de identidade/fallback/diagnóstico, disposições de falha, precedência e ModelUnavailableError.
  Pronto: testes validam campos estritos, seis nós de origem, IDs positivos, modelos distintos, motivos fechados e limites do diagnóstico; rejeitam dados extras/brutos. Matriz pura cobre retry/reserva direta/terminal e prevalência de cancelamento, prazo, limite e erro terminal posterior. Domínio sem I/O. Cobre RF-9 a RF-17 e RF-21/RF-22.

- [x] T015-05 — Validar a reserva opcional na configuração LLM.
  Dependências: T015-04.
  Entrega: estender [config.ts](../../src/llm/config.ts) com OPENROUTER_MODEL_FALLBACK/modelFallback e schemas Zod conforme [dados](./data-model.md).
  Pronto: testes aceitam ausência e ID distinto após trim; rejeitam vazio/espaços, tipo inválido e igualdade normalizada. Local continua sem chave/modelo e ignora campos LLM. Erro nomeia somente a variável; sem leitura de .env, consulta de rede ou mutação de process.env. Cobre RF-1 a RF-4 e CA-1.

- [x] T015-06 — Aplicar preflight antes dos recursos em todas as entradas.
  Dependências: T015-05.
  Entrega: transportar snapshot da reserva e validar antes da abertura de recursos em [index.ts](../../src/index.ts), [chat-cli.ts](../../src/chat-cli.ts) e [chat-application.ts](../../src/chat-application.ts), preservando entrada segura de credencial e injeções existentes.
  Pronto: spies/factories fake mostram que configuração inválida não abre Store/servidor/transporte em servidor, CLI ou composição direta; local continua sem LLM, ambiente global permanece intacto e caminhos de erro preservam fechamento dos recursos que lhes pertencem. Cobre RF-2/RF-3 e CA-1.

- [x] T015-07 — Preparar admissão física e espera cancelável no turno.
  Dependências: T015-02 e T015-04.
  Entrega: estender [chat-execution.ts](../../src/service/chat-execution.ts) com espera de retry pelo agendador existente e admissão por envio; manter consumidores atuais até a migração T015-13.
  Pronto: testes fake verificam 500 ms, abort/prazo antes e durante espera, remoção de timer/listener, resposta tardia ignorada e recusa no teto. Sem novo orçamento/timer global ou elevação de dez envios/vinte ferramentas/180 s; uma admissão incrementa uma vez, recusa não incrementa. Cobre RF-10/RF-18/RF-22 e CA-8.

- [x] T015-08 — Definir o ciclo único de consumo e o envelope de tentativa.
  Dependências: T015-04 e T015-07.
  Entrega: adaptar [model-client.ts](../../src/llm/model-client.ts), contratos internos e [tokens.ts](../../src/context/tokens.ts) para identidade, hooks de envio e finalização idempotente de usage; preservar consumidores auxiliares/legados por adaptação explícita.
  Pronto: testes demonstram uma medição por payload enviado e uma finalização por tentativa, usage válido mesmo em saída inválida, null irreversível após envio sem usage e nenhum consumo fictício antes do envio. ContextPruning e contadores auxiliares não se misturam. Cobre RF-15/RF-18/RF-19 e CA-7.

## Adaptadores e fábrica

- [x] T015-09 — Tornar o cliente nativo um adaptador classificável de uma tentativa.
  Dependências: T015-03, T015-04 e T015-08.
  Entrega: adaptar [openrouter-client.ts](../../src/llm/openrouter-client.ts) para capturar status/código/usage/model de forma validada antes da sanitização e executar hooks na fronteira física; permitir validação da operação antes do sucesso.
  Pronto: transporte fake confirma modelo fixo, um envio por invocação, mesmo protocolo/payload funcional, aborto, final não vazio, lote válido/duplicado e saída inválida com usage. ID efetivo só vem da resposta validada; fallback configurado de identidade não é chamado de efetivo. Auxiliares mantêm semântica de uma tentativa. Cobre RF-9 a RF-11, RF-15 e RF-19.

- [x] T015-10 — Adaptar o roteador estruturado à tentativa instrumentada.
  Dependências: T015-03, T015-04 e T015-08.
  Entrega: ajustar [route-model.ts](../../src/llm/route-model.ts), preservando withStructuredOutput/routerSchema, JSON Schema estrito, provider.require_parameters e retries de SDK/transporte zerados.
  Pronto: testes com SDK real sobre fetch fake comprovam guarda de um envio por tentativa, schema/tabela preservados, parsed null e resultado inválido como falha recuperável da tentativa, classificação anterior à sanitização, identidade comprovada em V-2 e medição do corpo/schema efetivamente serializado. Nenhum raw/prompt/segredo sai no trace. Cobre RF-9 a RF-11, RF-15/RF-19 e CA-4.

- [x] T015-11 — Implementar a fábrica central e sua política por inferência.
  Dependências: T015-02, T015-04 e T015-07 a T015-10.
  Entrega: novo `src/llm/model.ts` compondo primário com retry e reserva com withFallbacks, snapshot único, registro de falhas e guarda terminal; usar o adaptador validado em V-1, sem outro loop de retry.
  Pronto: testes verificam sucesso inicial, recuperação só no primário, esgotamento com/sem reserva, reserva direta, reserva sem retry, nova inferência no primário e equivalência funcional dos payloads. Cada envio passa pela admissão; reserva emite exatamente um evento depois de admitida e antes do transporte. Limite/prazo/cancelamento ou terminal da reserva não ficam ocultos pelo primeiro erro do core. Cobre RF-5 a RF-14, RF-18/RF-21/RF-22 e CA-2 a CA-4/CA-8.

- [x] T015-12 — Preparar a composição por modelo e separar clientes auxiliares.
  Dependências: T015-06 e T015-09 a T015-11.
  Entrega: em [chat-application.ts](../../src/chat-application.ts), introduzir construtor injetável por ID/operação e separar dependências do grafo, resumo e aprendizado. Preparar ativação conjunta em T015-13.
  Pronto: testes de composição preservam hooks legados sem reserva; injeção opaca com reserva sem dependências suficientes falha antes de I/O, sem rede implícita. Resumo/aprendizado mantêm políticas e ciclos de vida próprios; modo local não constrói modelos. Nenhuma credencial/modelo ativo global. Cobre RF-3 a RF-5 e CA-1/CA-11.

## Integração no grafo e nas bordas

- [x] T015-13 — Conectar a recuperação às seis origens de inferência do grafo.
  Dependências: T015-11 e T015-12.
  Entrega: migrar a fronteira comum em [production-GraniteSpeechProcessor.ts](../../src/graph/production-GraniteSpeechProcessor.ts) e o [serviço de roteamento](../../src/service/chat-router.ts), ativando a fábrica na composição. Fornecer nó/operação/validador; retirar contagem lógica e medição duplicadas no mesmo commit.
  Pronto: testes cobrem roteador/react/planExecute/executarPlano/reflect/revisar pela fábrica, com prepare único e override sem chamada ao roteador. Plano até 4.000 caracteres e revisão sem tools são validados dentro da tentativa; IDs já vistos, argumentos, autorização e execução de ferramentas continuam fora do retry. Cada envio conta uma vez, sem mudança de topologia ou replay. Cobre RF-5/RF-8 a RF-11/RF-18 a RF-20.

- [x] T015-14 — Associar identidade à resposta final aceita no grafo.
  Dependências: T015-08 e T015-13.
  Entrega: carregar identidade com cada resposta candidata e projetá-la em [chat-contracts.ts](../../src/service/chat-contracts.ts)/resultado do grafo.
  Pronto: testes verificam final primário/reserva, reserva apenas no roteador ou plano seguida de final primário e review substituindo identidade do draft. Nó resposta não inventa modelo; tentativa falha não substitui identidade válida nem produz sucesso fictício. Cobre RF-15/RF-16 e CA-5.

- [x] T015-15 — Integrar eventos causalmente e preservar diagnóstico em exceção.
  Dependências: T015-04, T015-11 e T015-13.
  Entrega: coletor por turno, correlação por inferência e integração única ao trace do grafo; projeção de fallback em erros de domínio tipados, sem anexar estado a erro arbitrário de terceiro.
  Pronto: testes verificam os seis nós, IDs sequenciais, primaryAttempts correto e ordem anterior a route/action/answer. Sem evento em retry primário, reserva negada ou modo local; sem duplicação por reducer/SDK. Reserva que falha ainda deixa diagnóstico validado e limitado; sem cause/prompt/trace operacional completo. Cobre RF-12 a RF-14/RF-17 e CA-3/CA-6/CA-10.

- [x] T015-16 — Publicar modelUsed nas métricas de sucesso e no modo local.
  Dependências: T015-14.
  Entrega: validar/projetar modelUsed na [whitelist de métricas](../../src/chat-metrics.ts), nos contratos de resultado e em [local-chat-responder.ts](../../src/service/local-chat-responder.ts)/[ConversationChat](../../src/service/conversation-chat.ts).
  Pronto: testes de schema/resultado aceitam string normalizada ou null local, rejeitam tipos inválidos e preservam as métricas atuais/routeReason. Usar efetivo validado ou configurado da tentativa final, sem revelar credencial ou alegar backend de alias. Cobre RF-4/RF-15/RF-16 e CA-1/CA-5.

- [x] T015-17 — Preservar persistência e precedência de erro na falha do turno.
  Dependências: T015-13 a T015-15.
  Entrega: integrar esgotamento/diagnóstico em [conversation-chat.ts](../../src/service/conversation-chat.ts), mantendo propriedade do encerramento de execução, append final e aprendizado atuais.
  Pronto: testes com Stores fake/:memory: demonstram que falha não faz append do par nem agenda aprendizado de resposta inexistente; sem answer/modelUsed de sucesso. Eventos sobrevivem quando apropriado; limite/prazo/cancelamento preservam sua classe. Conversa/resumo já confirmados não sofrem rollback inventado. Cobre RF-17/RF-21 a RF-23 e CA-6/CA-8.

- [x] T015-18 — Traduzir esgotamento para 503 no HTTP nativo.
  Dependências: T015-15 a T015-17.
  Entrega: ajustar [errors.ts](../../src/http/errors.ts) e testes HTTP do chat para MODEL_UNAVAILABLE e diagnostics.trace opcional conforme [contratos](./contracts/README.md).
  Pronto: testes HTTP fake comprovam 503 com/sem reserva e mensagem fixa, ausência de answer/metrics em erro e diagnóstico exclusivamente fallback quando houver. Preservar 400/404/422/504, 502 terminal/auxiliar e cancelamento de transporte; não forçar resposta após desconexão. Sem endpoint novo, Retry-After novo ou retry do pedido inteiro. Cobre RF-16/RF-17/RF-21/RF-22 e CA-6/CA-8.

- [x] T015-19 — Exibir identificação e diagnóstico sanitizado na CLI.
  Dependências: T015-15 a T015-18.
  Entrega: ajustar [chat-cli.ts](../../src/chat-cli.ts) e formatação das métricas para modelUsed no sucesso e fallback de diagnostics no erro.
  Pronto: testes com streams/serviço fake demonstram ID correto/null local, mensagem sanitizada, evento sem duplicação de summarize e nenhum cause/stack/corpo do provedor. Falha não muda conversationId nem imprime resposta artificial. Cobre RF-16/RF-17 e CA-5/CA-6.

## Integração, documentação e evidências

- [x] T015-20 — Verificar orçamento, uso e cancelamento através da recuperação completa.
  Dependências: T015-13, T015-15 e T015-17.
  Entrega: testes de integração entre fábrica, transportes, grafo e relógio fake, complementando testes locais.
  Pronto: cenários com 0/1/2 envios disponíveis recusam a próxima tentativa sem consumo/evento fictício; cada envio real conta e mede uma vez; falta de usage em qualquer tentativa mantém total null após recuperação. Abort/prazo durante espera/troca preservam cancelamento/504, removem listeners/timers e impedem envio tardio. Pruning/resumo continuam separados. Cobre RF-18/RF-19/RF-22 e CA-7/CA-8.

- [x] T015-21 — Provar ausência de replay e efeitos preservados em recuperação/falha.
  Dependências: T015-13, T015-15 e T015-17.
  Entrega: testes das três estratégias com ferramentas fake, incluindo uma mutação já executada antes de falha de geração e reserva posterior.
  Pronto: mutação ocorre uma vez; observação, IDs vistos, autorização original e flag consumida permanecem. Não repetir plano/roteamento aceitos ou contexto; falha de ferramenta/Store não ativa fallback. Esgotamento posterior não grava resposta nem declara rollback do efeito real. Cobre RF-8/RF-20/RF-23 e CA-9.

- [x] T015-22 — Verificar isolamento, concorrência e regressões de composição.
  Dependências: T015-12 a T015-19.
  Entrega: testes com dois turnos intercalados e regressões de local, override, três estratégias, fechamento, resumo e aprendizado.
  Pronto: IDs/modelos/usage/eventos/contadores não vazam entre turnos; inferência seguinte volta ao primário; auxiliares não herdam reserva/retry nem poluem modelUsed. Preservar contratos de ferramentas/histórico e callbacks pós-commit; nenhum estado global ou recurso residual. Cobre RF-4/RF-5/RF-8/RF-13/RF-15/RF-24 e CA-10/CA-11.

- [x] T015-23 — Atualizar os documentos com os contratos efetivamente implementados.
  Dependências: T015-18 a T015-22.
  Entrega: sincronizar [README](../../README.md), [spec](./spec.md), [plano](./plan.md), [pesquisa](./research.md), [dados](./data-model.md), [contratos](./contracts/README.md), [quickstart](./quickstart.md) e checklist; preservar histórico de decisões e revisões.
  Pronto: configuração opcional, tentativas/espera, nós/eventos, códigos comprovados, 503/erros específicos, consumo desconhecido e identidade efetiva/configurada refletem a execução real. Conferir links/exemplos documentais; criar example.ts somente se útil e com API existente, validando-o se criado. Sem .env ou revisão humana automática. Cobre RF-24 e CA-11.

- [x] T015-24 — Executar a validação final em Node 22 e registrar evidências.
  Dependências: T015-20 a T015-23.
  Entrega: rodar typecheck/suíte conforme [package.json](../../package.json) e adicionar `validation.md` nesta feature com versão do processo, comandos, resultados e limitações factuais.
  Pronto: testes e typecheck passam em Node 22 sem rede/credenciais reais; os onze critérios possuem evidência rastreável. Registrar bloqueios/baseline alheio sem alterar rascunhos não relacionados ou usar resultados da 014 como prova. Só marcar cada tarefa após sua evidência; revisão humana final continua item separado e pendente até manifestação. Cobre RF-24 e CA-11.

## Rastreabilidade

| Requisitos | Tarefas responsáveis |
| --- | --- |
| RF-1 a RF-4 | T015-05, T015-06, T015-12, T015-16, T015-22 |
| RF-5 a RF-8 | T015-02, T015-07, T015-11 a T015-13, T015-21, T015-22 |
| RF-9 a RF-11 | T015-03, T015-04, T015-09 a T015-11, T015-13 |
| RF-12 a RF-14 | T015-04, T015-11, T015-15, T015-18 |
| RF-15 e RF-16 | T015-08 a T015-10, T015-14, T015-16, T015-19, T015-22 |
| RF-17 | T015-15, T015-17 a T015-19 |
| RF-18 e RF-19 | T015-07 a T015-11, T015-13, T015-20 |
| RF-20 | T015-13, T015-21 |
| RF-21 a RF-23 | T015-04, T015-11, T015-17, T015-18, T015-20, T015-21 |
| RF-24 | Testes em cada tarefa técnica; T015-20 a T015-24 |

| Aceite | Verificação principal |
| --- | --- |
| CA-1 | T015-05, T015-06, T015-12, T015-16 |
| CA-2 | T015-02, T015-11, T015-13 |
| CA-3 | T015-11, T015-15 |
| CA-4 | T015-03, T015-04, T015-09 a T015-11, T015-13 |
| CA-5 | T015-14, T015-16, T015-19 |
| CA-6 | T015-15, T015-17 a T015-19 |
| CA-7 | T015-08 a T015-11, T015-13, T015-20 |
| CA-8 | T015-02, T015-07, T015-11, T015-17, T015-18, T015-20 |
| CA-9 | T015-21 |
| CA-10 | T015-15, T015-22 |
| CA-11 | T015-22 a T015-24 e suíte completa |

## Registro desta fase

Histórico: /speckit.task preparou a lista sem executar tarefas. Depois, /speckit.implement autorizou a implementação sob P-1. T015-02 a T015-24 foram marcadas somente após typecheck e 349 testes passarem em Node 22.20.0; evidências por aceite em [validation.md](./validation.md). T015-01 e revisões humanas permanecem pendentes. Sem example.ts novo, branch, commit ou deploy.
