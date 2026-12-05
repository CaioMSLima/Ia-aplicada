# Plano técnico 018 — War Room web

Status: desenho implementado sob autorização /speckit.implement; revisão formal pendente. Histórico do planejamento de 2026-11-05 preservado abaixo; ver [evidências](./validation.md). Pedido /speckit.planing autoriza preparar o plano da última feature indicada, 018; não confirma individualmente premissas nem encerra revisões humanas.

Referências: [spec](./spec.md), [constituição](../constitution.md), [pesquisa e decisões](./research.md), [modelo de dados](./data-model.md), [contratos](./contracts/README.md), [quickstart](./quickstart.md), [checklist](./checklists/requirements.md), [tarefas ainda não decompostas](./tasks.md).

## 1. Escopo e condição de planejamento

Planejar frontend Vite + React + TypeScript em web/, chat, trace tipado, aprovação, configurações, base /opspilot/ e CORS. Q-1 não recebeu resposta individual: adota-se P-6, backend completo de aprovação, **como proposta de planejamento**. Não registrar Q-1 como respondida ou spec formalmente aprovada. RF-10 e CA-8/9 são planejados sob essa condição; uma escolha posterior por frontend apenas exige ajustar o escopo antes de implementar.

Política proposta: o browser envia approvalMode: required. Leitura continua 200; open_incident/resolve_incident autorizados pela mensagem atual geram proposta 202 antes de escrever. Ausência desse campo preserva o comportamento de HTTP/CLI/MCP existentes. Isso protege o fluxo da War Room; não institui aprovação obrigatória para todos os clientes da API.

## 2. Arquitetura

Frontend: componentes → controlador de turnos → cliente HTTP → schemas/browser contracts.
Backend: HTTP → ConversationChat/ApprovalService → interfaces de Store → SQLite.
Domínio contém comandos, schemas, estados e transições puros. React, HTTP e banco não entram no domínio.

- Aplicação web independente, package.json e lockfile próprios, sem mudar o tsconfig NodeNext do backend. TS frontend com bundler/JSX e strict; versões exatas e engines serão verificadas e fixadas na implementação. Node 22.20+ atende a faixa Vite consultada; não instalar latest sem conferir.
- React com useReducer para estados explícitos; Fetch nativo e AbortController; sem biblioteca global de estado, roteador ou UI nesta versão. Uma página sob /opspilot/, details para trace e dialog nativo para configuração.
- Vite base /opspilot/, host 127.0.0.1, porta 5173 strictPort. Preview 4173 strictPort para validação de build. envDir: false e nenhuma chamada a loadEnv; o frontend não lê arquivos de ambiente. Origem da página como API inicial.
- Build não verifica tipos sozinho: scripts separados typecheck e build (typecheck antes de vite build).
- CSS com tokens semânticos, escala 4/8/12/16/24/32/48/64, tema do sistema e escolha opcional persistida. Resposta em texto seguro com white-space pre-wrap; Markdown rico fica fora desta versão.
- Contratos browser separados dos módulos de domínio atuais, pois o módulo de trace persistido importa aprendizado e pode carregar dependências Node. Schemas Zod browser-safe em web/src/api/contracts.ts; testes de contrato com fixtures validadas contra schemas reais do servidor evitam divergência.

## 3. Integração do chat e interrupção antes da escrita

Introduzir contexto por execução com approvalMode e requestId atribuído pela borda HTTP; nunca usar singleton mutável de autorização. Validação de entrada continua estrita, acrescentando apenas approvalMode opcional literal required. Sem ele, o fluxo existente não muda.

Adicionar uma porta de mutação por execução, usada pelo modo local, registro de ferramentas e grafo. A porta recebe comando canônico já validado e autorização calculada sobre a mensagem atual. Primeiro aplicar authorizeMutation/permitsMutation e limite de uma mutação por turno; somente depois verificar se exige aprovação. Histórico/modelo não autorizam escrita.

No modo required:
1. Preparar conversa e contexto como hoje.
2. Ferramentas de leitura executam normalmente.
3. Ao alcançar a primeira mutação autorizada, converter argumentos em comando imutável, verificar alvo e persistir proposta com TTL.
4. Retornar desfecho interno discriminado approval_required e encerrar o turno. Não executar a ferramenta, não continuar chamadas do lote, não enviar sucesso fictício ao modelo.
5. ConversationChat converte a suspensão em resposta determinística “Ação aguardando aprovação”, adiciona a troca ao histórico e retorna proposta. O HTTP emite 202 depois de salvar o snapshot final.

Usar sinal interno tipado de suspensão, capturado especificamente antes de tradução genérica de erros, tanto no grafo quanto no caminho local/estratégia legada. Ele carrega contexto preparado e proposta, e não conta como falha de ferramenta/provedor. Não precisa de checkpoint ou retomada do LangGraph: o turno termina e a decisão executa o comando armazenado, sem LLM. Um próximo chat retoma a conversa normalmente.

Trace mantém os seis tipos atuais; action pode indicar tentativa sem observation posterior. A resposta determinística esclarece pendência; não adicionar observation success ou simular resultado de ferramenta. approval é um campo de resposta separado, sem novo tipo de trace nesta fase.

Se o request for interrompido após persistir uma proposta e antes de entregar 202, a proposta não é executada; expira sem decisão. Se o snapshot/histórico falhar, não emitir cartão utilizável como sucesso. Não reenviar POST de chat automaticamente. Proposta e snapshot ficam em conexões distintas: não alegar atomicidade conjunta com histórico; apenas decisão + mutação local são atômicas. Registrar falha e permitir expiração das propostas órfãs.

## 4. Aprovação e garantia de decisão única

Porta ApprovalStore com create, findAuthorized e decideAndApply. ApprovalService valida identidade da proposta, token, expiração e comando, sem aceitar argumentos substitutos enviados pelo browser.

SqliteOpsStore passa a implementar também ApprovalStore, ou delegar a um componente com a MESMA conexão DatabaseSync. A decisão aprovada, mutação em incidents e resultado final são persistidos em um único BEGIN IMMEDIATE/COMMIT. Não chamar outro OpsStore que abra conexão/commit independente. Extrair operações síncronas internas de escrita para reutilizar SQL/validações sem transações aninhadas.

- Negar: transição pending → denied, sem tocar incidents.
- Aprovar: pending → approved com execution succeeded ou failed. Para falha de domínio conhecida sem efeito, salvar approved + failed + código sanitizado. Falha de armazenamento faz rollback de tudo e devolve erro; GET informa o estado persistido.
- Mesma decisão repetida retorna o resultado armazenado com 200. Decisão oposta retorna 409; expirada retorna 410.
- SQLite serializa disputa entre conexões; uma proposta gera no máximo uma mutação comprometida. Testar concorrência em banco temporário com duas conexões/processos, além do mock.
- Ler validade dentro da transação com um relógio capturado; TTL proposto 15 minutos. Sem worker de execução e sem efeitos remotos, porque transação local não pode garantir exclusão de efeitos externos.
- Capability aleatória de 32 bytes emitida no 202, digest SHA-256 armazenado. GET/decisão exigem Bearer; userId/conversationId são correlação, não autenticação. Token só na memória do cartão; não escrever em logs, trace, URLs, localStorage ou snapshot.
- Decisão tem resposta determinística e resultado estruturado. Não reabrir agente nem registrar outro turno de chat automaticamente. O cartão mostra o resultado; se desejado, o operador pode enviar outra mensagem.

## 5. Observabilidade e compatibilidade

Escolha D-6: armazenamento aditivo v2 para turnos approvalMode required. Preservar DDL exato e registros v1, inclusive trace_events/request_usage existentes e comparador de schema no startup.

Criar requests_v2, trace_events_v2 e request_usage_v2 com constraints equivalentes ampliadas para schemaVersion 2, sucesso HTTP 200 ou 202 e novos erros permitidos. Não reconstruir nem remover tabelas antigas. Legacy continua escrevendo v1; modo required escreve v2 em sucesso, falha e cancelamento.

RequestStore roteia gravação pela versão, consulta por ID em ambas e falha se encontrar ID duplicado entre versões. UUID é gerado uma vez; conferir colisão ao abrir o request e ao gravar. Consulta de status faz UNION ALL das projeções v1/v2 e respectivos usos, com mesmas bordas temporais e agregação existente. GET /requests continua mesmo caminho e retorna schemaVersion discriminado.

202 é atendimento aceito com sucesso no transporte (outcome succeeded), não aprovação/execução concluída. Uma aprovação posterior não modifica o snapshot final. /status continua agregando turnos de chat; decisões/preflight não entram como novos chats ou consumo LLM. Token e comando bruto da proposta não entram em snapshots. Limites de trace/redaction continuam iguais.

Risco: duplicação de DDL. Gerar estruturas v2 por funções estáticas comuns, sem alterar o SQL v1 normalizado esperado. Atualizar parsers e testes de consumidores do RequestRecord para união v1/v2. Prova técnica obrigatória G-2 antes de implementar o restante da observabilidade.

## 6. Frontend, detalhes e instâncias

Estado global: configuração validada, generation, userId, conversationId opcional, lista de turnos. Cada turno retém apiBase e generation originais. Ação de rede só parte de handlers; não de efeitos de montagem, prevenindo POST duplicado em StrictMode. Reducer é puro.

Cliente captura base, generation e token antes de enviar. Normalizar URL com barra final e construir caminhos relativos sem barra inicial; não aceitar URL absoluta devolvida pelo backend como destino de decisão. Ao trocar API, abortar chamadas, incrementar generation, limpar contexto ativo e ignorar respostas antigas mesmo se abort não for respeitado. Não transportar cartões da instância anterior.

Persistir apenas URL preferida, tema e userId estável por API normalizada, gerado por crypto.randomUUID; sem credenciais de provedor. localStorage indisponível/corrompido gera fallback em memória com feedback. Recarregar não restaura histórico, tokens ou propostas.

Trace: renderizar inline quando disponível; caso ausente, consultar snapshot por requestId explicitamente ao abrir. Validar envelopes conhecidos; normalizador distinto para evento inline/persistido, preservando ocultação. Evento de tipo futuro é marcador unsupported; evento conhecido malformado é erro de contrato, nunca cast silencioso. GET pode ser repetido manualmente; POST não tem retry automático. Uma consulta de decisão após perda da resposta pode confirmar pending e permitir tentativa explícita; servidor deduplica.

## 7. CORS e configuração

Módulo HTTP de CORS antes de chamar rotas, observações ou parsers de corpo. Origens de OPSPILOT_CORS_ORIGINS: JSON array de origens HTTP(S), normalizadas sem path/query/fragment/userinfo; vazio por padrão. Sem wildcard, null ou reflexão irrestrita. Validar no startup e falhar configuração inválida.

Preflight apenas das rotas suportadas, validar método/cabeçalhos; permitido → 204 sem negócio; rejeitado → 403, método desconhecido → 405 e rota desconhecida → 404. Origin permitida recebe ACAO específico, Vary: Origin, métodos GET/POST/OPTIONS conforme rota, cabeçalhos Content-Type e Authorization, exposição X-Request-id. Preservar Vary já existente. CORS nas respostas de erro da API também. Sem cookies: credentials omit, sem Access-Control-Allow-Credentials. Não relaxar CORS do Vite como solução para a API.

Requests sem Origin mantêm comportamento CLI/mesma origem atual. CORS não impede clientes fora do navegador de chamar a API; os guardrails e o token da proposta continuam responsáveis por suas regras. O servidor permanece em loopback, como hoje; publicação remota não faz parte do plano.

## 8. Arquivos e módulos previstos

Nomes abaixo são destinos propostos, não arquivos já implementados.

| Área | Arquivos previstos ou existentes afetados | Finalidade |
| --- | --- | --- |
| Web | web/package.json, lockfile, index.html, vite.config.ts, tsconfig*.json | Aplicação e build isolados, base e scripts |
| UI | web/src/main.tsx, App.tsx, components/ChatPanel.tsx, ApprovalCard.tsx, TracePanel.tsx, SettingsDialog.tsx, styles/tokens.css | Fluxos, tema, semântica e layout |
| Estado/rede | web/src/state/war-room.ts, api/client.ts, api/contracts.ts, api/trace.ts, settings.ts | Reducer, geração, contratos, adaptação e persistência |
| Domínio novo | src/domain/approval.ts | Comandos fechados, proposta, decisão e erros |
| Serviço novo | src/service/approval-service.ts, mutation-gate.ts | Gate por turno, capability e decisão |
| Persistência | src/store/approval-store.ts, approval-schema.ts, in-memory-approval-store.ts | Porta, constraints e mock transacional |
| Operações existentes | src/store/sqlite-ops-stores.ts, src/ops-application.ts | Decisão + incidents na mesma conexão |
| Chat existente | src/domain/conversation.ts, src/service/chat-contracts.ts, conversation-chat.ts, ops-chat.ts, src/agents/llm-tool-registry.ts, src/graph/production-GraniteSpeechProcessor.ts, src/service/llm-chat-strategy.ts, src/chat-application.ts | Propagar required e suspender mutação local/LLM |
| HTTP | src/http/approval-routes.ts, cors.ts, server.ts, chat-routes.ts, errors.ts, src/index.ts | Rotas, CORS e composição/encerramento |
| Observação | src/domain/request-observation.ts, src/service/request-observation.ts, src/store/request-schema.ts, sqlite-request-store.ts, in-memory-request-store.ts, request-store.ts | União v1/v2 e projeção de status |
| Verificação | *.test.ts junto à lógica, web/e2e/ e fixtures compartilhadas de contrato | Regressão, integração e smoke de navegador |
| Documentação futura | README raiz e web/README.md | Operação após implementar, sem segredos |

## 9. Estratégia de testes e rastreabilidade

Usar node:test via tsx para domínio, reducers, cliente com Fetch injetado, schemas e serviços; não introduzir outro runner. Backend com fakes offline de modelos/relógio, Stores em memória e SQLite :memory:. Banco temporário isolado somente para reabertura/concorrência. Navegador automatizado em fase de implementação por harness Playwright executado a partir de node:test, com API fake; versões/dependência a conferir antes de adoção. Não escrever testes que apenas espelhem componentes.

| Aceite | Evidência prevista |
| --- | --- |
| CA-1 | Dev e build servido em /opspilot/, reload, assets e overlays sem 404 |
| CA-2 | POST duas vezes, corpo validado e conversationId reutilizado |
| CA-3 | Limites, NUL, validação e bloqueio de envio simultâneo |
| CA-4 | 4xx/5xx, JSON inválido, timeout e nenhum POST repetido |
| CA-5/6 | Seis tipos, correlação callId, persistido/inline, seq, redaction, null, unsupported e erro |
| CA-7 | 202 válido vs incompleto, zero escrita antes da decisão, local e três rotas do grafo |
| CA-8/9 | Aprovar/negar, token inválido, expiração exata, rollback, repetição, oposição, reabertura e corrida entre conexões |
| CA-10/11 | Prefixo da API preservado, Cancelar, storage falho, geração trocada e resposta tardia |
| CA-12 | CORS nas respostas 200/202/4xx/5xx, Authorization, Origin hostil, Vary e zero negócio no OPTIONS |
| CA-13 | Teclado/foco, dialog, zoom, 320 px, dois temas, contraste e movimento reduzido |
| CA-14 | Backend typecheck/test, frontend typecheck/test/build, navegador e evidências manuais |

Regressões: contratos 200 sem required, autorização explícita, tool budgets, histórico, MCP/CLI, snapshots v1, agregados da 017, política de segredos e fechamento dos recursos.

## 10. Ordem de execução futura e gates

1. H-1: revisar spec/premissas, confirmar escopo Q-1 e decisões D-1 a D-9; não presumir feito.
2. G-1: provar suspensão sem efeito para modo local e três rotas, com required e autorização; legado mantém execução atual.
3. G-2: provar persistência aditiva v2, leitura de v1 e /status misto sem contagem duplicada, sem quebra do comparador do startup.
4. G-3: provar atomicidade de decisão/mutação com duas conexões e interrupção antes/depois do COMMIT.
5. Construir contratos e fluxo backend, então frontend e CORS; a integração depende dos três gates.
6. H-2: revisão do plano e complementos e autorização para decompor tarefas.
7. H-3: revisão de tarefas e autorização para implementar. Validar e documentar evidências na fase adequada.

Gates G são provas técnicas futuras e não implementações executadas neste planejamento. Revisões H permanecem abertas.

## 11. Riscos e decisões pendentes

- Q-1 continua pendente de confirmação individual; o plano é completo sob a proposta D-1.
- Mais de um cliente pode continuar operando sem required; uma política global obrigatória seria mudança de compatibilidade distinta.
- A atomicidade cobre somente mutações locais do banco e a mesma proposta; uma nova mensagem/proposta é outra operação.
- Capability perdida em reload não é recuperável nesta versão; pendência expira sem execução. Não fingir reidratação de cartão sem autorização.
- Snapshot não pode revelar token; sanitização e testes de ausência obrigatórios.
- Versões de frontend e harness, origem real de publicação e TTL proposto devem ser revisados/fixados antes da implementação.
- Nenhum teste, build, migração ou instalação foi executado nesta fase documental.

Histórico: 2026-11-05 — /speckit.planing autorizou elaborar este plano e os quatro complementos. Inspeção das portas de ferramenta, grafo, modo local, Store SQLite, DDL de requests e startup confirmou os pontos de integração e constraints. Não há implementação nem revisão humana marcada.


## Implementação autorizada e estado atual

Atualização de 2026-11-05: /speckit.implement autorizou executar o desenho de backend integrado e frontend. Os trechos acima preservam o planejamento e seu histórico; o comportamento entregue e os ajustes efetivos estão nas [evidências](./validation.md). Revisões humanas formais não foram marcadas.

A implementação usa gate isolado por AsyncLocalStorage, ApprovalStore transacional na conexão de operações, snapshots v2 aditivos e CORS com exceção para mesma origem. A UI usa React 19.3.1/Vite 8.3.6. O harness de navegador usa o runner nativo Playwright; testes puros e backend usam node:test. A interface está disponível com os comandos do [README web](../../web/README.md).

## Alteração de gravidades — 2026-11-06

Autorizada diretamente pelo pedido do usuário: low/medium/high tornam-se os valores canônicos públicos; mediu é um alias de escrita do chat para medium. Atualizar schemas Zod, autorização, prompt, sementes, contratos web, exemplos e testes. Preservar SQLite v1 com codec na Store: encode ao gravar e decode ao ler incidentes/alertas e command/result das aprovações. O gerador de CHECK de approvals continua usando o vocabulário privado v1. Não substituir títulos, mensagens ou histórico já gravados. Validar contrato estrito, as três gravidades no chat local/LLM, banco legado, aprovações pendentes/concluídas, suíte completa, typechecks, build e navegador. Revisões formais anteriores não são marcadas automaticamente.
