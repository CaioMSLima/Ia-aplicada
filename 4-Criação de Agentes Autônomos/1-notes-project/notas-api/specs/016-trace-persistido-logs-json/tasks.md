# Tarefas 016 — Trace persistido e logs JSON

Data: 2026-11-02.
Status: 28 entregas técnicas concluídas e verificadas; 384 testes e typecheck passaram no Node 22.20.0. Revisões/decisões humanas de T016-01 permanecem pendentes. Evidências em [validation.md](./validation.md).

Referências: [spec](./spec.md), [plano](./plan.md), [pesquisa](./research.md), [dados](./data-model.md), [contratos](./contracts/README.md), [validação](./quickstart.md), [checklist](./checklists/requirements.md), [constituição](../constitution.md).

## Condições de execução

Histórico: /speckit.task autorizou a decomposição documental, sem iniciar implementação ou aprovar revisões. O comando posterior /speckit.implement com exemplo de gravação/log autorizou executar e continuar as entregas técnicas; isso não marca revisão humana formal. A ordem abaixo preserva as dependências do desenho; cada tarefa representa uma entrega com seus testes, adequada a um commit.

- **H-1:** revisão humana da spec e do plano/complementos, incluindo Q-1 (payload SQLite), Q-2 (falha de persistência), R-1 (selagem/status preparado), limites e propriedade dos eventos. P-1/P-2 continuam condicionais, sem escolha confirmada.
- **H-2:** passagem explícita para implementação recebida no comando posterior. Revisão humana formal destas tarefas continua separada; não foi marcada automaticamente.
- **G-1:** prova executável do suporte SQLite/JSON/CHECK/FK/rollback em Node 22 antes de integrar o Store. A tarefa T016-02 produz essa evidência; os resultados anteriores da 015 não a substituem.

Atualização de execução: T016-01 permanece aberta exclusivamente pelas decisões/revisões humanas ainda não registradas. As dependências técnicas que apontam a ela têm sua autorização de execução satisfeita pelo pedido explícito de implementação; não se presume aprovação do restante. T016-02 a T016-29 foram executadas sob P-1/P-2 e R-1 do plano, com evidências próprias e marcação somente após verificação. Não repetir perguntas apresentadas nem resolver decisões humanas por silêncio. Se a revisão alterar Q-1/Q-2/R-1, ajustar documentos/implementação/aceites de forma explícita.

Caminhos novos citados em código são propostas do plano. Links apontam para arquivos existentes. Não ler/criar .env, não adicionar pacotes, não mudar budgets/estratégias e não corrigir rascunhos de outras features.

## 1. Decisões e prova de persistência

- [ ] T016-01 — Registrar decisões e revisões humanas da feature.
  - Dependências: H-1 e H-2; bloqueada enquanto não houver manifestação humana correspondente.
  - Entrega: registrar a decisão efetivamente recebida para Q-1/Q-2/R-1 na [spec](./spec.md), [plano](./plan.md), [dados](./data-model.md), [contratos](./contracts/README.md) e [checklist](./checklists/requirements.md), preservando o histórico; adaptar tarefas se mudar a política.
  - Pronto: decisões e escopo coerentes entre os artefatos, autoria/evidência da revisão registradas e passagem para implementação explícita. A existência desta tarefa não conta como aprovação.

- [x] T016-02 — Provar os recursos SQLite exigidos pelo desenho em Node 22.
  - Dependências: T016-01.
  - Entrega: teste isolado com DatabaseSync/:memory: e reabertura temporária para JSON/CHECK/FK, nulabilidade, type/node, transação pai/filhos e rollback; registrar versão efetiva e resultado na [pesquisa](./research.md). Sem abrir banco real da aplicação.
  - Pronto: SQL direto inválido é rejeitado, FK está habilitada na conexão, falha no filho não deixa pai e inicialização repetida preserva dados. Eventual incompatibilidade bloqueia o Store até revisão do desenho, sem reset nem extensão carregável. Este é G-1.

## 2. Domínio, projeções e Store

- [x] T016-03 — Definir schemas e erros do agregado de observação.
  - Dependências: T016-01.
  - Entrega: criar `src/domain/request-observation.ts` com UUID v4 canônica, versões, enums, associação type/node, sequência/count, tempos/status e erros previstos nos [dados](./data-model.md); reusar domínios existentes e testar validações cruzadas.
  - Pronto: casos válidos, campos extras, enums desconhecidos, sequência inválida e combinações incompatíveis são testados; domínio não importa HTTP, stream ou SQLite. Registry de códigos possui teste de paridade para uso posterior no DDL.

- [x] T016-04 — Implementar projeção sanitizada de payloads e limites.
  - Dependências: T016-03.
  - Entrega: projetores puros por type com whitelist, política aprovada em Q-1 e redactionReason; testes de identificadores, padrões conhecidos, conteúdo livre e tamanhos UTF-8/JSON. Excluir argumentos/resultados brutos, prompts, headers e causas antes de serializar.
  - Pronto: canários e extras não escapam; campo proibido/grande é removido inteiro com flags; 8 KiB de answer e 16 KiB de payload consideram escapes. Limites de 512 eventos/1 MiB de agregado não produzem trace truncado apresentado como completo. Não afirmar detecção universal de segredo/PII.

- [x] T016-05 — Definir métricas por disponibilidade e projeção de metadados do registro.
  - Dependências: T016-03.
  - Entrega: schemas/projetores estritos das catorze métricas, métricas não iniciadas/parciais/completas, códigos sanitizados e campos conhecidos de conversa/modo; testes de null, valores finitos, limites e contexto existente.
  - Pronto: desconhecido não vira zero, latência do turno difere da duração HTTP e falha não inventa modelUsed. Reason livre/ID inseguro não passa pela projeção; política para códigos desconhecidos coincide com os [dados](./data-model.md).

- [x] T016-06 — Criar interface RequestStore e implementação em memória.
  - Dependências: T016-03, T016-04, T016-05.
  - Entrega: `src/store/request-store.ts` e mock em memória com saveFinal/get, validação do agregado e testes de isolamento/imutabilidade.
  - Pronto: salvar agregado idêntico é no-op; mesmo ID divergente falha sem sobrescrever; ausência difere de erro; nenhum chamador altera o registro salvo por referência. Não criar persistência em memória implícita para produção.

- [x] T016-07 — Criar DDL idempotente com constraints e propriedade de conexão.
  - Dependências: T016-02, T016-03, T016-04, T016-05, T016-06.
  - Entrega: `src/store/request-schema.ts`, inicialização transacional, CHECKs de domínios fechados/JSON, PKs, FK explícita e busy_timeout de 1.000 ms; testes SQL diretos de paridade com schemas e coexistência com tabelas anteriores.
  - Pronto: repetir inicialização preserva dados, enum/type/node/null inválidos falham, schema incompatível falha sem reset e não se sobrescreve versão global de outras features. Conexão própria versus externa tem fechamento testável.

- [x] T016-08 — Implementar SQLite RequestStore atômico e leitura consistente.
  - Dependências: T016-06, T016-07.
  - Entrega: `src/store/sqlite-request-store.ts` com prepared statements, BEGIN IMMEDIATE/COMMIT/ROLLBACK, comparação idempotente e leitura ordenada por seq em snapshot consistente; testes :memory: e reabertura de arquivo temporário.
  - Pronto: falha entre pai/filhos ou no commit não deixa agregado parcial; colisão divergente não usa REPLACE; JSON/count/versão/ordem corrompidos viram erro sanitizado, não ausência. Leitura/reabertura preservam agregado e tabelas anteriores; sem retry de negócio.

## 3. Logger e observação por atendimento

- [x] T016-09 — Definir entradas e projeção de logs exclusivamente de metadados.
  - Dependências: T016-03, T016-04, T016-05.
  - Entrega: schemas/projetores puros para os quatro eventos e níveis fixos dos [contratos](./contracts/README.md), com testes de whitelist e serialização JSONL.
  - Pronto: logger não recebe snapshot/payload inteiro; conteúdo de answer, reason livre, userId, body, causa e campos extras são excluídos. Cada entrada serializa um objeto JSON e newline; níveis e tipos numéricos são determinados pelo contrato.

- [x] T016-10 — Implementar logger limitado com backpressure e falhas isoladas.
  - Dependências: T016-09.
  - Entrega: `src/obs/logger.ts`, sink injetável, tryWrite, fila/diagnósticos e flush limitado, com Writable fake e relógio controlado.
  - Pronto: write(false) admite a linha uma vez e pausa próximas até drain; erro síncrono/assíncrono não provoca replay ou log recursivo. Testar 512 linhas/1 MiB, linha de 4 KiB, flush de 1.000 ms e não destruir stream externo. Resposta não aguarda drain/flush.

- [x] T016-11 — Implementar port tipado, ledger e selagem por atendimento.
  - Dependências: T016-03, T016-04, T016-05.
  - Entrega: `src/service/turn-observation.ts` e port opcional em [RunOptions](../../src/service/chat-contracts.ts); coletor com sequência causal, metadados/métricas conhecidos e snapshot imutável, sem ID global ou I/O nos nós.
  - Pronto: mesmo timestamp/eventos iguais mantêm ocorrências distintas; atendimentos concorrentes não se misturam. Falha de captura fica registrada sem lançar para o negócio; seal ocorre uma vez, excesso não aparenta sucesso e callbacks tardios são no-op. Chamador sem port mantém compatibilidade.

- [x] T016-12 — Implementar serviço de início, finalização e consulta.
  - Dependências: T016-06, T016-08, T016-10, T016-11.
  - Entrega: `src/service/request-observation.ts` com ID/relógios/logger/Store injetados, begin/finalize/find e erros de domínio; testes de todas as transições e precedências aprovadas em Q-2/R-1.
  - Pronto: ID é gerado antes da validação, snapshot é salvo uma vez e falha não tenta salvar recursivamente seu próprio erro. Sob P-2, captura/gravação falhas preparam 500 com mesmo ID e preservam metadados permitidos do resultado original. Falha apenas do logger não altera Store/resultado; nenhum método repete chat/ferramenta.

## 4. Produtores causais e métricas reais

- [x] T016-13 — Publicar contadores, usage pendente e latência no produtor real.
  - Dependências: T016-05, T016-11.
  - Entrega: adaptar [ChatExecution](../../src/service/chat-execution.ts), [ContextMeter](../../src/context/tokens.ts) e [TurnModel](../../src/llm/model.ts), com testes de sucesso/falha/abort e dependência que ignore signal.
  - Pronto: tentativa sinaliza usage pendente antes do await; abort que vence finally deixa promptTokens desconhecido, sem soma parcial falsa. Latência é congelada antes de fechar execução e contadores não são inferidos do trace. Budgets atuais e consumo físico da 015 permanecem válidos.

- [x] T016-14 — Observar contexto e identidade somente quando conhecidos.
  - Dependências: T016-11, T016-13.
  - Entrega: adaptar [chat-context.ts](../../src/service/chat-context.ts) e [conversation-chat.ts](../../src/service/conversation-chat.ts) para atualizar conversa verificada/criada, seleção/pruning e métricas antes da próxima espera suscetível a falha; testes de contexto parcial.
  - Pronto: body inválido não cria identidade artificial; erro posterior mantém somente dados já conhecidos. Local tem llmCalls conhecido como zero e toolCalls não instrumentado como null; sem aumentar recall/resumo/aprendizado para observabilidade.

- [x] T016-15 — Emitir route/action/observation na origem do grafo.
  - Dependências: T016-11, T016-13, T016-14.
  - Entrega: adaptar [grafo](../../src/graph/production-GraniteSpeechProcessor.ts) e ferramentas para ledger único: route após decisão/override, action após validar lote/IDs, observation dentro do loop ao conhecer cada resultado; testes por estratégia e exceção posterior.
  - Pronto: efeito da primeira ferramenta permanece observado quando a seguinte lança antes do delta; reducer/retorno HTTP não emitem novamente. Todo evento conserva node válido e ordem causal, sem deduplicação por conteúdo ou execução adicional.

- [x] T016-16 — Integrar fallback ao ledger preservando diagnósticos da 015.
  - Dependências: T016-11, T016-13, T016-15.
  - Entrega: adaptar [model.ts](../../src/llm/model.ts) para emitir fallback na admissão real da reserva e fornecer o subconjunto diagnóstico existente pelo mesmo ledger; testes de retries/reserva e falha total.
  - Pronto: um fallback físico gera uma ocorrência correlacionada antes da reserva; eventos/custos não duplicam. modelUsed só identifica resultado final válido e erros 502/503/422/504 preservam os diagnósticos previstos, sem expor exceções.

- [x] T016-17 — Atribuir summarize ao proprietário no commit.
  - Dependências: T016-11, T016-14, T016-15.
  - Entrega: adaptar [summary-coordinator.ts](../../src/service/summary-coordinator.ts) e contexto para port por consumidor proprietário; emitir após commit antes de retornar preparação e remover caminho HTTP duplicado, preservando callbacks da CLI.
  - Pronto: shared não recebe evento artificial; proprietário cancelado/selado não é reaberto por commit tardio. Falha de contexto após resumo confirmado mantém o evento conhecido; testes cobrem compartilhamento, cancelamento, commit e ausência de duplicação.

- [x] T016-18 — Promover answer somente após confirmação do histórico.
  - Dependências: T016-14, T016-15, T016-16, T016-17.
  - Entrega: ajustar [conversation-chat.ts](../../src/service/conversation-chat.ts), [grafo](../../src/graph/production-GraniteSpeechProcessor.ts), runner/consumidores afetados e [local-chat-responder.ts](../../src/service/local-chat-responder.ts): candidata no nó e evento final após validar resultado/append. Incluir testes das novas fronteiras.
  - Pronto: append falho não publica answer final; sucesso mantém tipo/node/conteúdo e histórico. Falha posterior da observação não apaga resposta já confirmada nem repete append; chamadas locais/diretas mantêm contrato coerente.

## 5. Composição, HTTP e encerramento

- [x] T016-19 — Compor Store/logger/serviço com dependências e propriedade explícitas.
  - Dependências: T016-08, T016-10, T016-12, T016-18.
  - Entrega: adaptar [index.ts](../../src/index.ts), [chat-application.ts](../../src/chat-application.ts) e factory HTTP para composição de observabilidade quando /chat estiver habilitado; testes de startup/preflight/falha e recursos próprios/externos.
  - Pronto: usar caminho resolvido OPSPILOT_DB existente e conexão de auditoria independente; sem configuração nova ou Store em memória silencioso. Factory de tarefas continua compatível; CLI não cria registros HTTP. Falha de startup libera somente recursos próprios já abertos.

- [x] T016-20 — Integrar correlação e finalização de /chat antes da resposta.
  - Dependências: T016-12, T016-18, T016-19.
  - Entrega: adaptar [server.ts](../../src/http/server.ts), [chat-routes.ts](../../src/http/chat-routes.ts) e [errors.ts](../../src/http/errors.ts) para begin anterior a método/query/body, port do atendimento, ID em JSON/header e finalização única em sucesso/erro/abort; testes da matriz aprovada.
  - Pronto: erros atendidos pela rota mantêm requestId e Allow/Connection; input/header externos não definem identidade. Sob P-2, save precede envio e falha prepara erro fixo com mesmo ID; socket fechado não recebe resposta. R-1 diferencia cancelamento pré-seal de status preparado imutável após commit.

- [x] T016-21 — Implementar GET /requests/:id somente leitura.
  - Dependências: T016-08, T016-12, T016-20.
  - Entrega: `src/http/request-routes.ts` e roteamento com validação Zod, envelope estrito {request, trace} e tradução dos erros dos [contratos](./contracts/README.md); testes de rota e spies de dependências.
  - Pronto: 200 ordenado inclusive trace vazio, 400 UUID/query inválidos, 404 ausente, 405 com Allow: GET e 500 sanitizado para falha/corrupção. GET não cria registros, reemite trace, recalcula métricas nem chama modelo/recall/ferramentas/aprendizado; sem endpoint de listagem.

- [x] T016-22 — Drenar finalizações antes de fechar recursos próprios.
  - Dependências: T016-19, T016-20, T016-21.
  - Entrega: controlar atendimentos e promessas de finalização no lifecycle de [server.ts](../../src/http/server.ts)/[index.ts](../../src/index.ts), parar aceitação/abortar, selar/drenar e então fechar Store e flush do logger; testes de microtasks e callbacks tardios.
  - Pronto: evento close do servidor não fecha banco antes de finalizar observações; não há espera indefinida de modelo que ignore abort. Callback após seal não acessa conexão fechada; recursos externos permanecem abertos e flush respeita prazo de 1.000 ms.

## 6. Integração, documentação e evidências

Os testes unitários pertencem às entregas anteriores. As tarefas seguintes cobrem interações entre camadas, sem repetir testes apenas para espelhar implementação.

- [x] T016-23 — Verificar identidade HTTP, concorrência e consulta sem efeitos.
  - Dependências: T016-20, T016-21, T016-22.
  - Entrega: testes node:test de loopback com IDs/relógio/Store/modelo fake para local/LLM, erros antes do turno, reenvio, intercalamento e GET; cobrir CA-1/CA-2/CA-3/CA-9.
  - Pronto: JSON/header/registro/log usam mesmo ID por atendimento, concorrentes são distintos e isolados, trace pré-turno é vazio e métricas não iniciadas são nulas. Consulta não muda contadores nem quantidade de registros; parser anterior à rota permanece fora da promessa de resposta JSON.

- [x] T016-24 — Verificar prefixos em falhas, abort e limites de captura.
  - Dependências: T016-13, T016-14, T016-15, T016-16, T016-17, T016-18, T016-20, T016-22.
  - Entrega: cenários determinísticos de CA-4/CA-5/CA-6 com ferramenta concluída antes de erro, mesmo timestamp, fallbacks repetidos, limites/prazo e abort que vence finally; fronteiras de eventos/bytes dos [dados](./data-model.md).
  - Pronto: seq preserva todas as ocorrências conhecidas e métricas parciais honestas, sem answer artificial ou uso inventado. Limite exato passa; excesso gera erro de captura sob política aprovada, sem sucesso truncado. Callback tardio não muda snapshot nem provoca novo efeito.

- [x] T016-25 — Verificar consistência SQLite e falhas após efeitos confirmados.
  - Dependências: T016-08, T016-12, T016-20, T016-21, T016-22.
  - Entrega: fault injection entre pai/filho/commit, leitura, ocupação do banco, repetição idêntica/conflito, reabertura/coexistência e mutação/histórico confirmados antes da falha; cobrir CA-7/CA-8/CA-12.
  - Pronto: rollback não afeta agregado anterior, read não mascara corrupção e política Q-2/precedência é comprovada com ID preservado. Nada repete ferramenta/modelo/append nem desfaz efeitos de negócio; recurso externo não fecha e erro não divulga path/SQL/cause.

- [x] T016-26 — Verificar segurança das projeções e independência do logger.
  - Dependências: T016-04, T016-09, T016-10, T016-20, T016-21, T016-22.
  - Entrega: testes de integração CA-10/CA-11/CA-12 com canários em cada origem proibida, newline/extras, IDs inseguros, fila cheia, write(false)/drain, erro assíncrono e flush expirado; comparar projeções SQLite/log.
  - Pronto: todas as linhas admitidas são objetos JSONL de metadados, uma emissão não duplica write e GET/callback não reemite evento. Falha apenas do sink não muda resposta/persistência nem gera recursão. Política SQLite aprovada e redaction inteira são verificadas sem ampliar promessa de sanitização.

- [x] T016-27 — Verificar compatibilidade de resumo, estratégias, local e CLI.
  - Dependências: T016-16, T016-17, T016-18, T016-20, T016-22.
  - Entrega: regressões integradas de resumo proprietário/shared/cancelado, falha de append, três estratégias/override, resiliência, histórico/contexto/aprendizado e chamadas locais/diretas/CLI, conforme CA-6/CA-13.
  - Pronto: commit de resumo observado uma vez pelo proprietário aberto; answer só após append; callback interativo/saída CLI conservados sem requests HTTP implícitos. Budgets, campos públicos anteriores e comportamento de erro fora da observabilidade permanecem cobertos.

- [x] T016-28 — Atualizar documentos e exemplos afetados com o contrato implementado.
  - Dependências: T016-23, T016-24, T016-25, T016-26, T016-27.
  - Entrega: atualizar [README](../../README.md), [spec](./spec.md), [plano](./plan.md), [pesquisa](./research.md), [dados](./data-model.md), [contratos](./contracts/README.md), [quickstart](./quickstart.md) e [checklist](./checklists/requirements.md), preservando decisões/histórico. Conferir exemplos existentes afetados; example.ts só se útil com API implementada e validável.
  - Pronto: caminhos/links e exemplos documentais correspondem ao comportamento provado, limites e status preparado estão explícitos, nenhuma revisão humana é marcada sem evidência e rascunhos alheios permanecem intactos. Exemplo executável adicionado/alterado é validado sem rede/credencial.

- [x] T016-29 — Executar verificação completa em Node 22 e registrar evidências finais.
  - Dependências: T016-23, T016-24, T016-25, T016-26, T016-27, T016-28.
  - Entrega: executar npm run typecheck e npm test na raiz, confirmar runtime efetivo dos filhos e registrar comandos/resultados/rastreabilidade dos treze CA e limitações em `validation.md` da feature; validar links/JSON e atualizar tarefas apenas com evidências reais.
  - Pronto: suíte e typecheck passam após todas as mudanças, gates/falhas novas estão cobertos e evidências são da 016. Revisão humana final permanece separada e pendente até manifestação humana; sem usar 349 testes anteriores como aprovação nem produzir commit automaticamente.

## Rastreabilidade de aceites

| Critério da spec | Entregas principais | Verificação integrada |
| --- | --- | --- |
| CA-1 — correlação e compatibilidade | T016-11, T016-12, T016-19, T016-20 | T016-23 |
| CA-2 — erros anteriores ao turno | T016-05, T016-12, T016-20 | T016-23 |
| CA-3 — isolamento/IDs distintos | T016-06, T016-11, T016-20 | T016-23 |
| CA-4 — métricas honestas | T016-05, T016-13, T016-14 | T016-24 |
| CA-5 — ordem/idempotência | T016-06, T016-08, T016-11, T016-15, T016-16 | T016-24, T016-25 |
| CA-6 — prefixo/abort/summary/answer | T016-14, T016-15, T016-17, T016-18, T016-22 | T016-24, T016-27 |
| CA-7 — atomicidade/precedência | T016-02, T016-07, T016-08, T016-12, T016-20 | T016-25 |
| CA-8 — durabilidade/coexistência | T016-02, T016-07, T016-08, T016-19 | T016-25 |
| CA-9 — GET somente leitura | T016-08, T016-12, T016-21 | T016-23, T016-25 |
| CA-10 — sanitização | T016-03, T016-04, T016-05, T016-09 | T016-26 |
| CA-11 — JSONL/origem única | T016-09, T016-10, T016-11, T016-15, T016-16, T016-17 | T016-26 |
| CA-12 — falhas sem replay | T016-08, T016-10, T016-12, T016-20, T016-22 | T016-25, T016-26 |
| CA-13 — regressões/verificação final | T016-18, T016-19, T016-28 | T016-27, T016-29 |

## Registro desta fase

Histórico: decomposição preparada em 2026-11-02 a partir do plano e quatro complementos, inicialmente com 29 tarefas abertas e sem código. Pedido posterior autorizou a execução técnica; o exemplo acrescentou userId validado ao registro SQLite/GET, mantendo-o fora dos logs. Progresso técnico e provas da implementação estão nas [evidências](./validation.md) e no [checklist](./checklists/requirements.md). T016-01 não é concluída por essa autorização parcial; revisões humanas não são presumidas e não houve commit automático.
