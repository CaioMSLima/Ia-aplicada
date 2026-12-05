# Tarefas — Feature 003: persistência de operações com SQLite

Origem: [especificação 003](./spec.md) e [plano técnico 003](./plan.md).
Referência: [constituição](../constitution.md).

Status: implementacao ampliada autorizada e validada; veja evidencias atuais. Itens 2, 3 e 11 mantem pendencias especificas de regras externas e runtime Node.js 22.

- [x] 1. Consolidar os contratos e caminhos reais do OpsPilot nos artefatos da feature.
  Dependências: disponibilização da referência OpsPilot (Q-1).
  Pronto quando: spec e plano identificarem interface e assinaturas reais, tipos/enums, fixture Mercadinho, service, composição, tools, testes e benchmark; confirmar `OpsSotre`/`OpsStore` e o destino solicitado `src/store/sqlite-ops-stores.ts`. Registrar como integrar a referência sem converter TaskStore em armazenamento operacional. Se o alvo for outro repositório, revisar os caminhos antes de executar tarefas de código.

- [ ] 2. Consolidar regras das tools e decisões de comportamento/configuração.
  Dependências: tarefa 1 e respostas a Q-2/Q-3.
  Pronto quando: spec e plano registrarem as seis regras, comportamento de serviço/runbook ausente e incidente inexistente/já resolvido, obrigatoriedade de summary, formato temporal e ordenação; registrar a decisão sobre Node.js 22.13+, caminhos relativos ao diretório de execução e variável vazia. Não inventar as regras ausentes.

- [ ] 3. Adequar o runtime e documentar os comandos de validação do projeto alvo.
  Dependências: tarefa 2 e revisão humana dos artefatos antes de implementar.
  Pronto quando: metadados e documentação refletirem a versão Node.js decidida; importação de DatabaseSync e criação/fechamento de banco :memory: funcionarem no runtime; typecheck e testes existentes passarem sem driver externo ou ORM.

- [x] 4. Estender tipos, schemas e contratos operacionais preservando o mock.
  Dependências: tarefa 3.
  Pronto quando: incidentes representarem resolved_at e summary anuláveis, filtro aceitar open/resolved/all com default open, e a interface contemplar as consultas necessárias; mock atender ao contrato revisado com testes de domínio e cenários de memória passando. Preservar assinaturas e erros consolidados nas tarefas 1–2.

- [x] 5. Criar o ciclo de vida e DDL do SqliteOpsStore.
  Dependências: tarefa 4.
  Pronto quando: a classe no destino confirmado implementar a interface, abrir DatabaseSync, criar service/alerts/incidents/runbook idempotentemente no construtor, mapear tipos e fechar a conexão; incluir NOT NULL, chaves, relações confirmadas e CHECK em cada campo fechado. Testes :memory: devem comprovar esquema, nulabilidade e rejeição SQL direta de valores inválidos; falha de inicialização deve liberar recursos. Se a interface exigir métodos ainda não entregues, concluir esta tarefa em conjunto com a tarefa 6 em um commit coerente, sem stubs de sucesso.

- [x] 6. Implementar as operações existentes da interface com statements preparados.
  Dependências: tarefa 5; observar o agrupamento de commit previsto nela.
  Pronto quando: todas as operações existentes estiverem implementadas com SQL literal, parâmetros vinculados e mapeamento explícito de linhas; testes de contrato :memory: preservarem os comportamentos do mock. Não deixar métodos provisórios que silenciem operações ou finjam persistência.

- [x] 7. Implementar o seed Mercadinho idempotente e transacional.
  Dependências: tarefa 6.
  Pronto quando: fixture canônica produzir cinco serviços, seis alertas (três firing, três resolved) e runbooks de checkout/payments/auth; reaplicação não duplicar nem sobrescrever alterações; conflito direcionado à chave não ocultar outros erros. Testes devem confirmar rollback de seed parcial e reaplicação sem perda (CA-3 a CA-5).

- [x] 8. Completar abertura e resolução persistentes no fluxo Service → Store.
  Dependências: tarefas 6–7.
  Pronto quando: abertura e resolução respeitarem os contratos revisados, gravarem status/resolved_at/summary atomicamente e retornarem sucesso apenas após persistir; testes cobrirem campos iniciais anuláveis, resultado final, ausência, repetição e preservação dos demais incidentes (CA-6). Se já houver implementação parcial na tarefa 6, esta tarefa completa regras, integração e cobertura, sem duplicar trabalho.

- [x] 9. Implementar consultas de incidentes e runbooks pelo service.
  Dependências: tarefa 8.
  Pronto quando: consultas open/resolved/all e runbook por serviço usarem statements estáticos preparados, retornarem o formato consolidado e não alterarem dados; testes cobrirem filtros, coleção vazia, ordenação e ausência conforme contrato (CA-7, CA-9).

- [x] 10. Adicionar as tools list_incidents e consultar_runbook.
  Dependências: tarefa 9.
  Pronto quando: tools chamarem somente o service, validarem entradas com Zod e apresentarem descrições em todos os campos e enums aplicáveis; testes :memory: verificarem default open, três filtros, enum inválido, runbooks, ausência e envelopes de erro/sucesso (CA-7 a CA-9).

- [ ] 11. Revisar descrições e schemas de todas as tools existentes.
  Dependências: tarefas 2 e 10.
  Pronto quando: cada tool atender às seis regras confirmadas, open_incident explicitar quando usar e todo campo tiver .describe(), com enums nos domínios fechados. Validar schemas relevantes por testes e registrar revisão textual das seis regras, sem considerar um teste de presença de texto suficiente para provar qualidade semântica (CA-11).

- [x] 12. Injetar SQLite na composição operacional e manter mock no benchmark.
  Dependências: tarefas 7–11.
  Pronto quando: composição usar OPSPILOT_DB/default ./data/opspilot.db, tratar :memory: sem I/O de diretório, criar diretório pai para arquivo e fechar a conexão no encerramento; erros não acionarem fallback silencioso. Testes devem cobrir configuração, falhas e ciclo de vida, e o benchmark deve continuar injetando explicitamente o mock reproduzível (CA-2, CA-12).

- [x] 13. Migrar a suíte existente das tools para SQLite :memory: isolado.
  Dependências: tarefa 12.
  Pronto quando: cada teste criar e fechar sua própria conexão, aplicar fixture apropriada e preservar as expectativas existentes; testes do mock e cenários determinísticos do benchmark continuarem válidos (CA-12). Não substituir cenários de regressão por testes mais fracos.

- [x] 14. Comprovar persistência real em arquivo e falhas sem perda de dados.
  Dependências: tarefa 13.
  Pronto quando: testes com diretório temporário exclusivo abrirem/resolverem incidente, fecharem e reabrirem banco recuperando os campos; reinicialização/seed preservarem alterações e schema incompatível falhar sem recriação destrutiva. Limpeza deve fechar conexões antes de remover somente os recursos do teste (CA-1, CA-3, CA-6).

- [x] 15. Documentar uso e concluir a verificação da feature.
  Dependências: tarefa 14.
  Pronto quando: README explicar runtime, OPSPILOT_DB, caminho relativo, seed, encerramento e limites síncronos; confirmar exclusão de banco e auxiliares em /data/ pelo Git, alterando .gitignore apenas se necessário. Executar npm test e npm run typecheck no projeto alvo; revisar ausência de SQL concatenado e statements preparados em todas as consultas; registrar resultados e rastreabilidade CA-1 a CA-13 sem declarar revisão humana concluída (CA-13).

## Limites de execução

### Respostas detalhadas — concluído em 2026-10-23

- [x] 17. Melhorar a apresentação de todas as respostas do chat conforme a referência visual do usuário.
  Dependência: tarefa 16; mudança autorizada diretamente pelo usuário.
  Pronto: listas de incidentes com quantidade, ID/título, serviço, severidade, estado e datas; resolvidos exibem resumo. Resumo por serviço calculado dos registros; listas vazias e singular/plural tratados. Alertas e serviços detalhados, runbooks numerados, confirmações com ID e orientações de uso. Nenhuma causa ou medição é inventada; severidades canônicas e dados JSON preservados. Formatação centralizada em ops-chat-format.ts, com textos persistidos escapados para Markdown.
  Evidências: npm test passou com 85 testes, incluindo quatro novos de respostas; npm run typecheck e checagem TypeScript dos exemplos passaram. Revisão humana final permanece pendente.

### Extensão HTTP /chat — solicitada e concluída em 2026-10-23

- [x] 16. Disponibilizar POST /chat no servidor existente com {message} → {answer, action, data, mode}.
  Dependências: tools e composição SQLite das tarefas 10 e 12; autorização explícita do usuário para implementar o exemplo HTTP original.
  Pronto: frase de p99/checkout cria incidente sev2 e retorna answer; persistência confirmada após reabertura. Interpretador local limitado, sem LLM ou consulta de métricas; negações, condições e ordens incompletas/ambíguas não gravam. JSON bruto de curl -d aceito somente em /chat; /tasks preserva sua validação. Conexão operacional é fechada no encerramento/falha de inicialização. Documentação PowerShell/curl atualizada.
  Evidências: npm test passou com 81 testes (três novos de chat HTTP); npm run typecheck e checagem TypeScript dos exemplos passaram no Node.js 24.16.0. Testes de processos foram isolados com OPSPILOT_DB=:memory:.

### Implementação parcial com referência fornecida — 2026-10-23

O usuário forneceu código de referência e solicitou sua implementação. Foi criado o contrato inicial de incidentes em [ops-store.ts](../../src/store/ops-store.ts), os schemas em [incident.ts](../../src/domain/incident.ts) e a implementação em [sqlite-ops-stores.ts](../../src/store/sqlite-ops-stores.ts). Esta autorização permite implementar esse contrato antes de obter os demais modelos, substituindo o bloqueio total anteriormente registrado.

Entregue: DDL idempotente de incidents; title (corrigindo tile); severity sev1/sev2/sev3; status open/mitigated/resolved conforme a nova referência; filtros open/resolved/all; abertura com UUID e data ISO; resolução atômica por UPDATE, com resumo anulável e repetição preservando a primeira resolução; erro de domínio para ID ausente; caminho por OPSPILOT_DB/default, criação do diretório pai, fechamento e SQL fixo preparado sem concatenação. As decisões de resumo opcional, repetição idempotente e datas ISO são adotadas para o novo contrato, não atribuídas a um contrato preexistente.

Validação: npm run typecheck passou e npm test passou com 69 testes, incluindo quatro novos testes de incidentes. Ambiente observado: Node.js 24.16.0; execução no Node.js 22 ainda não foi verificada. O exemplo da feature agora executa o ciclo de incidentes em :memory:.

As tarefas amplas acima permanecem abertas: ainda faltam tipos e fixtures de serviços/alertas/runbooks, seed canônico Mercadinho, mock operacional, composição operacional, tools e as seis regras. Não se declara a feature 003 completa nem as tarefas 1–15 integralmente concluídas por esta entrega parcial.

### Tentativa de implementação — 2026-10-22

O usuário solicitou `/speckit.implement`, autorizando a fase de implementação. A inspeção do checkout e das branches disponíveis identificou somente `main` e `origin/main`; os arquivos de aplicação presentes são do domínio de tarefas. Não foram localizados a interface operacional, os tipos OpsPilot, o mock Mercadinho ou as tools citadas na especificação. A tarefa 1 permanece bloqueada por Q-1 e nenhuma tarefa foi marcada como concluída. Para prosseguir, é necessário fornecer o caminho/branch do código de referência ou autorizar expressamente a criação desse domínio do zero, com decisões novas para os contratos e fixtures ausentes. A revisão das seis regras continua dependendo de Q-2.

As tarefas 1–2 resolvem as dependências externas já registradas na spec. A ordem não autoriza criar modelos ou regras presumidos enquanto essas dependências estiverem abertas. A lista mantém a persistência JSON de tarefas fora do escopo. O próximo passo do fluxo é a revisão humana destas tarefas e, após resolver as dependências, a implementação explicitamente solicitada.

## Evidencias atuais - 2026-10-23

O pedido de prosseguir autoriza completar os modelos ausentes localmente. As quatro tabelas, seed compartilhado, mock, service, registro de seis tools, composicao, CLI e benchmark estao implementados. A fixture Mercadinho e local, nao recuperada de um mock externo. Spec, modelo, contratos e quickstart registram as decisoes atuais e substituem os bloqueios historicos acima.

Validacao: 78 testes passaram, incluindo tools SQLite/mock, rollback do seed, CHECKs SQL em :memory:, persistencia em arquivo e CLI entre processos. Checagens de tipos da aplicacao e exemplos passaram. Benchmark deterministico validado. Dados e auxiliares em /data/ ignorados pelo Git.

Pendencias dos itens 2/11: texto das seis regras externas nao fornecido; revisao por seis criterios locais documentada nos contratos. Item 3: runtime disponivel e Node.js 24.16.0; execucao no Node.js 22 ainda nao verificada. Nenhuma revisao humana final e marcada automaticamente.
