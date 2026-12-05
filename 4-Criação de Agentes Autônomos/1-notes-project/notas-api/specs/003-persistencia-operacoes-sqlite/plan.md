# Plano técnico — Feature 003: persistência de operações com SQLite

Spec de origem: [003-persistencia-operacoes-sqlite.md](./spec.md).
Referência: [constituição](../constitution.md).

Status: implementação autorizada por `/speckit.implement`, referência enviada e pedido de prosseguir. Q-1/Q-3 consolidadas para domínio local; Q-2 permanece como comparação externa pendente. O desenho inicial abaixo é histórico e complementado pelo estado atual.

## Estado implementado — 2026-10-23

Melhoria de apresentação solicitada: src/service/ops-chat-format.ts contém funções puras para listas e confirmações. OpsChat mantém o reconhecimento de comandos e delega a formatação, sem alterar o banco ou action/data/mode. Textos do banco são escapados para Markdown; datas são exibidas em pt-BR com UTC explícito. Resumo por serviço é calculado dos registros, sem inferir causas nem converter severidades para escalas não definidas. Runbooks são divididos em orientações preservando conteúdo. Testes com SQLite :memory: cobrem as respostas completas e integridade dos dados.

Extensão autorizada posteriormente: src/service/ops-chat.ts interpreta um conjunto explícito de comandos locais e chama o registro de tools. src/http/chat-routes.ts implementa POST /chat com readJson limitado a 16 KiB e schema estrito de mensagem. src/http/server.ts despacha /chat sem modificar as rotas /tasks. src/index.ts cria a composição operacional ao iniciar e a fecha no evento close ou em falha ao escutar. Testes antigos de processos usam OPSPILOT_DB=:memory: para não tocar no banco real.

Resposta: {answer, action, data, mode:"local"}. Não há consulta de métricas, agente remoto, memória conversacional ou generalização de linguagem por LLM. Negação/condição em ordens de mutação é recusada, assim como ausência/ambiguidade de serviço ou severidade; o exemplo original usa sua frase como título, com serviço/severidade explícitos. A rota admite JSON bruto com o media type padrão de curl -d somente para compatibilidade; /tasks continua exigindo application/json.

Fluxo: ops-cli/tools → OpsService → OpsStore → SqliteOpsStore. createOpsApplication injeta SQLite por padrão e permite mock explícito. A CLI operacional é um ponto de entrada próprio; o servidor de tarefas permanece com sua composição existente.

Arquivos: src/domain/ops.ts e mercadinho.ts (modelos/seed), src/store/ops-schema.ts (DDL literal), src/store/sqlite-ops-stores.ts (quatro tabelas, seed transacional e queries), src/store/in-memory-ops-store.ts (mock), src/service/ops-service.ts, src/agents/tools.ts, src/ops-application.ts, src/ops-cli.ts e src/ops-bench.ts.

O [modelo](./data-model.md), os [contratos](./contracts/README.md) e o [quickstart](./quickstart.md) detalham o desenho atual. O seed é cenário local compartilhado; descrições usam seis critérios locais, com comparação externa pendente. A tabela incidents já entregue é preservada sem reconstrução: novos incidentes verificam serviço na store; alerts/runbook possuem FKs.

## 1. Arquitetura

Preservar o fluxo HTTP/CLI ou tools → Service → Store. Domínio mantém tipos, validações e regras puras. A implementação SQLite encapsula conexão, statements, mapeamento de linhas e persistência, respeitando as assinaturas reais da interface operacional. Não converter assinaturas síncronas/assíncronas por suposição: `DatabaseSync` é síncrono, mesmo quando chamado por uma interface que retorne Promise.

### Pré-requisito de integração

O checkout inspecionado contém TaskStore e tarefas JSON, sem OpsStore, tipos de operações, agentes ou benchmark. Antes de definir tarefas executáveis, localizar a referência OpsPilot e conferir nome da interface (o pedido menciona `OpsSotre`), métodos, erros, tipos, fixtures, composição e formatos de saída. Não adaptar TaskStore para representar incidentes nem migrar a feature 002 nesta mudança.

### Arquivos e pontos de alteração previstos

Os caminhos operacionais abaixo são destinos solicitados ou propostas; sua existência e localização devem ser confirmadas na referência OpsPilot.

| Área/arquivo relativo | Mudança planejada |
| --- | --- |
| `src/store/sqlite-ops-stores.ts` | Criar SqliteOpsStore implementando a interface operacional, com conexão DatabaseSync, DDL idempotente no construtor e statements preparados. Manter o nome solicitado até revisão. |
| Interface operacional existente, a localizar | Preservar contratos e acrescentar consultas de incidentes/runbooks apenas se faltarem; manter compatibilidade do mock. |
| `src/domain/`, módulos operacionais a localizar | Acrescentar campos de resolução e schema do filtro; reutilizar tipos/enums e erros existentes. |
| `src/service/`, service operacional a localizar | Aplicar regras de abertura/resolução e consultas pela interface, sem SQL. |
| Fixture Mercadinho, a localizar | Reutilizar os dados canônicos no seed e nos cenários reproduzíveis, sem inventar os outros dois serviços ou conteúdo dos runbooks. |
| `src/agents/tools.ts` | Acrescentar list_incidents e consultar_runbook; revisar descrições e schemas de todas as tools pelas seis regras. |
| Composição operacional, a localizar | Resolver configuração, criar diretório quando necessário e injetar SQLite no service; preservar mock explícito no benchmark. |
| Testes operacionais, a localizar | Usar SQLite :memory: em cada teste de tool/store e preservar cobertura do mock. |
| `.gitignore` | Conferir cobertura dos bancos e arquivos auxiliares em /data/, já ignorado. |
| `README.md` | Documentar runtime, caminho relativo, configuração, inicialização, seed e encerramento. |

### Inicialização e ciclo de vida

1. A composição lê somente `process.env.OPSPILOT_DB`, sem ler arquivos .env. Ausência usa `./data/opspilot.db`; propor rejeitar valor vazio, com erro claro. Resolver caminhos relativos ao diretório de execução e documentar essa escolha.
2. Para banco em arquivo, criar o diretório pai recursivamente. Para o valor literal `:memory:`, não resolver como caminho nem criar diretórios.
3. O construtor abre DatabaseSync e cria as quatro tabelas por DDL estático com CREATE TABLE IF NOT EXISTS. Em falha de inicialização, fechar a conexão antes de propagar o erro.
4. Inicializar o seed idempotente em transação, antes de disponibilizar o service. Preparar statements somente após a criação do esquema.
5. A composição é dona da conexão: fechar no encerramento normal e no teardown dos testes. Não fechar por chamada de tool. Evitar APIs de descarte disponíveis apenas em versões mais novas.

Não fazer fallback silencioso para memória em caso de falha ao abrir arquivo, schema incompatível ou escrita negada. DDL idempotente não é migração: banco preexistente incompatível deve gerar diagnóstico, sem DROP ou recriação destrutiva.

## 2. Modelos de dados e schemas Zod

| Tabela | Modelo e restrições |
| --- | --- |
| `service` | Espelhar o tipo de serviço; chave estável do mock; CHECK de tier e demais campos fechados realmente presentes. |
| `alerts` | Espelhar alerta e relações do domínio; CHECK de severity e status, incluindo firing/resolved conforme o contrato. |
| `incidents` | Espelhar incidente; acrescentar resolved_at e summary anuláveis; CHECK de status e demais campos fechados. |
| `runbook` | Espelhar runbook e vínculo ao serviço; preservar conteúdo e cardinalidade reais. |

Os valores exatos de tier/severity, nomes de chaves e representação temporal dependem dos tipos ausentes e não serão presumidos. Converter explicitamente SQL NULL para a representação anulável revisada. Manter a representação de datas e IDs do domínio. Acrescentar NOT NULL aos campos obrigatórios e CHECK com literais estáticos revisados para todo domínio fechado. Não montar CHECK por concatenação em runtime.

Caso os modelos possuam relacionamentos, declarar FKs correspondentes, verificar sua aplicação na conexão e inserir fixtures na ordem exigida. Não criar relações novas sem suporte no domínio. Decidir índices a partir das consultas reais, começando pelas chaves e filtros de estado/serviço; evitar índices especulativos.

Nas fronteiras das tools, validar `status` com enum open/resolved/all e default open, com descrição no campo. Validar `service` conforme o identificador canônico do domínio e descrever formato e significado. Aplicar `.describe()` em cada campo, inclusive opcionais e aninhados. Não introduzir enum fixo de serviços se o domínio permitir novos serviços cadastrados.

Mapear linhas SQL explicitamente para objetos de domínio e verificar os formatos recuperados. Falhas previsíveis de armazenamento devem usar classes/códigos de erro do projeto; detalhes internos de SQL ficam fora das respostas públicas. Restrições SQL complementam a validação Zod.

### Seed e transações

Usar IDs estáveis da fixture e INSERT parametrizado com conflito direcionado à chave canônica e DO NOTHING. Não usar REPLACE, UPSERT que atualize dados operacionais ou INSERT OR IGNORE genérico, que pode ocultar violações de outras restrições. Inserir os cinco serviços, seis alertas e runbooks de checkout/payments/auth em uma única transação; falha exige rollback. Reexecução completa registros canônicos ausentes e preserva os existentes.

Executar comandos transacionais estáticos preparados. Caso a resolução exija mais de uma gravação, executá-las na mesma transação. A atualização de incidente deve preservar identidade e campos anteriores e gravar estado, resolved_at e summary atomicamente. A regra de resolução repetida depende de Q-3.

### Consultas

Preparar SQL literal por operação usando `database.prepare`. Vincular parâmetros por placeholders e executar com run/get/all. Para listagem, manter statements estáticos separados para all e para status vinculado, sem concatenar cláusulas WHERE. Definir ordenação determinística conforme o contrato revisado. Não interpolar identificadores, filtros ou valores no SQL. Até o DDL usa texto fixo, revisável, sem interpolação.

## 3. Contratos de entrada e saída

| Operação | Entrada | Saída e comportamento |
| --- | --- | --- |
| `list_incidents` | Objeto com status opcional: open, resolved ou all; default open. | Coleção no formato de incidentes já utilizado pelo OpsPilot, com filtro aplicado na store. Coleção sem correspondência retorna vazia. |
| `consultar_runbook` | Objeto com service validado pelo identificador atual. | Runbook do serviço no formato existente. Ausência de serviço/runbook depende de Q-3. |
| Abertura existente | Preservar schema e regras atuais. | Incidente persistido antes de comunicar sucesso; campos de resolução seguem os valores iniciais do contrato revisado. |
| Resolução existente | Preservar identificador e entradas atuais; confirmar obrigatoriedade de summary. | Estado e campos de resolução persistidos atomicamente antes de comunicar sucesso. Incidente ausente/já resolvido depende de Q-3. |

Não criar rotas HTTP ou comandos CLI novos sem contratos OpsPilot de referência. Preservar os envelopes de resposta e tradução de erros existentes. A tool deve chamar o service, sem acessar DatabaseSync.

Revisar a descrição de open_incident para explicitar quando usar, baseada nos gatilhos reais do domínio. As seis regras devem ser obtidas e aplicadas textualmente à revisão; não substituir por uma lista inventada. Nomes finais dos métodos internos de Store/Service serão derivados da interface real.

## 4. Decisões e trade-offs

| Decisão | Consequência |
| --- | --- |
| Node.js 22.13.0 ou superior dentro da linha 22 | Proposta de mínimo para usar node:sqlite sem --experimental-sqlite. Atualizar engines/documentação na implementação após revisão. O módulo continua experimental na documentação consultada. |
| DatabaseSync nativo, sem ORM/driver externo | Atende ao pedido e reduz dependências; as chamadas bloqueiam o event loop. Adequado ao escopo local, sem prometer throughput de serviço concorrente. |
| SQL estático e parametrizado | Evita interpolação de entradas; exige revisar separadamente os statements e as listas de CHECK quando o domínio mudar. |
| Seed por chave canônica, sem atualização | Preserva operações já realizadas; não corrige automaticamente conteúdo alterado pelo usuário. |
| :memory: por instância de teste | Isolamento e execução rápida; precisa de teste adicional em arquivo para comprovar persistência após reabertura. |
| Mock mantido no benchmark | Preserva comparabilidade dos cenários; alterações de interface precisam ser verificadas nas duas implementações. |
| Sem migração implícita de schema | Evita perda de dados; mudanças futuras de colunas precisarão de migração explícita. |

### Dependências e decisões humanas pendentes

- **Q-1:** Disponibilizar referência OpsPilot; confirmar interface, métodos, arquivos de composição e fixture Mercadinho. Impede vincular o plano aos arquivos reais e gerar tarefas precisas de implementação.
- **Q-2:** Disponibilizar as seis regras. Impede concluir a revisão das descrições.
- **Q-3:** Confirmar retornos de ausência e resolução repetida, obrigatoriedade do resumo e formatos de datas/saídas conforme os contratos atuais.
- **Propostas para revisão:** mínimo Node.js 22.13.0, caminhos relativos ao diretório de execução e erro para OPSPILOT_DB vazio.

## 5. Estratégia de testes com node:test

| Nível | Cobertura e vínculo com a spec |
| --- | --- |
| Store/seed em :memory: | Cinco serviços, seis alertas nas contagens esperadas, três runbooks; reaplicar seed e verificar identidade, ausência de duplicações e preservação de alterações (CA-3 a CA-5). |
| Incidentes em :memory: | Abrir, consultar e resolver; conferir campos anuláveis iniciais e campos finais; entradas e erros conforme Q-3; demais incidentes preservados (CA-6). |
| Filtros | open, resolved, all, padrão open, coleção vazia e enum inválido; ordenação definida e ausência de alteração por leitura (CA-7, CA-8). |
| Restrições SQL | Para cada campo fechado de cada tabela, tentar valor fora do domínio por SQL preparado direto e verificar rejeição CHECK; conferir também valores válidos e nullable permitido. Esse teste não deve passar apenas pela validação Zod (CA-10). |
| Runbooks | Conteúdo correspondente à fixture para checkout/payments/auth; ausência conforme Q-3 (CA-9). |
| Tools e service | Executar testes existentes com nova store :memory: por teste, preservar envelopes/erros, validar campos e defaults; inspecionar descrições e enums e aplicar revisão das seis regras (CA-11, CA-12). |
| Atomicidade | Provocar falha em uma etapa do seed/operação composta e verificar ausência de escrita parcial e possibilidade de recuperação. |
| Arquivo temporário | Criar banco exclusivo de teste, abrir/resolver incidente, fechar e reabrir; confirmar dados e ausência de sobrescrita pelo seed (CA-1, CA-3). |
| Configuração/composição | Caminho padrão, personalizado, :memory:, vazio e falhas de abertura; verificar injeção e fechamento. Nunca usar banco real do usuário (CA-2). |
| Regressão/benchmark | Manter testes de TaskStore/CLI/HTTP existentes e cenários determinísticos do mock; conferir que benchmark injeta mock explicitamente (CA-12). |
| Revisão estática | Conferir statements preparados, ausência de SQL concatenado e exclusão dos dados pelo Git (CA-13). |

Fechar conexões em teardown e usar diretórios temporários exclusivos apenas nos testes em arquivo; remover somente recursos criados pelo teste. Ao implementar, executar `npm test` e `npm run typecheck` na raiz efetiva do package.json do projeto alvo, no runtime revisado. Este plano altera somente documentação: testes da funcionalidade não foram executados e sua aprovação não é declarada.

## 6. Documentação consultada

Consulta via Context7 à [documentação oficial Node.js 22 — SQLite](https://nodejs.org/docs/latest-v22.x/api/sqlite.html). DatabaseSync foi adicionado em 22.5.0; o módulo deixou de exigir a flag experimental em 22.13.0. A API é síncrona, aceita :memory: e oferece statements com parâmetros vinculados. Não usar a opção timeout do construtor se adotado o mínimo 22.13.0: ela foi adicionada em 22.16.0. O desenho de seed, transações e camadas acima é uma proposta para este projeto.
    
## Documentos complementares

- [Pesquisa e decisoes](./research.md).
- [Modelo de dados](./data-model.md).
- [Contratos](./contracts/README.md).
- [Guia de validacao](./quickstart.md).
- [Exemplo TypeScript](./example.ts).
    
Estes documentos consolidam os artefatos existentes; sua criacao nao implica revisao humana ou implementacao concluida.
