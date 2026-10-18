# Tarefas — Feature 001: gerenciamento de tarefas

Spec: [001-gerenciamento-de-tarefas.md](./001-gerenciamento-de-tarefas.md).
Plano: [001-gerenciamento-de-tarefas-plan.md](./001-gerenciamento-de-tarefas-plan.md).
Princípios: [constitution.md](./constitution.md).

Status: 18 tarefas concluídas. Q-1, Q-2 e Q-3 aprovadas pelo usuário em 2026-10-18 ("sim para todas"). A solicitação posterior "Pode finalizar todas as trefas" autorizou executar as tarefas restantes sem novas pausas entre fatias. Revisão humana final pendente; evidências registradas abaixo.

Cada item representa uma tarefa para um único commit. Só marcar uma tarefa após comprovar seu critério de pronto. Toda tarefa com lógica deve incluir os testes correspondentes e terminar com `npm run test` e `npm run typecheck` passando sob Node.js 22, na raiz da aplicação. As tarefas documentais e de preparação têm critérios próprios descritos abaixo. A autorização mais recente permite concluir todas as fatias e entregar o conjunto para revisão, sem criar commits automaticamente.

Arquitetura aprovada: store em memória no servidor e CLI cliente HTTP, com perda das tarefas no reinício. Não existe alternativa de persistência pendente.

- [x] 1. Resolver as decisões da spec e revisar os artefatos.
  - Dependências: nenhuma; requer respostas e revisão humana.
  - Escopo: registrar Q-1 (compartilhamento e duração dos dados), Q-2 (normalização, limite, métrica de tamanho e repetição do título) e Q-3 (filtro omitido, conclusão repetida, remoção e erros). Confirmar no plano a composição da CLI e os contratos propostos. Adaptar esta lista às decisões.
  - Pronto: spec com critérios de aceite para as decisões resolvidas, plano consistente e revisão humana registrada antes da implementação. Nenhuma regra pendente apresentada como aprovada.
  - Evidência: resposta "sim para todas" em 2026-10-18; spec consolidada com CA-10 a CA-18 e plano atualizado para a arquitetura aprovada. Tarefa documental, sem execução de código.

- [x] 2. Alinhar a configuração de desenvolvimento ao Node.js 22.
  - Dependências: 1.
  - Escopo: verificar runtime e compatibilidade das dependências; alinhar `@types/node` e o lockfile à linha 22, mantendo ESM e strict. Verificar os guardrails de deny list e pre-commit previstos no plano e registrar lacunas para decisão, sem inventar políticas ou executar ações destrutivas.
  - Pronto: runtime 22 e dependências compatíveis verificados; instalação reproduzível; scripts de teste e tipos preservados; lacunas de guardrails resolvidas ou encaminhadas para revisão antes de continuar. Se ainda não houver fontes ou testes, registrar essa limitação em vez de declarar checks verdes.
  - Evidência (2026-10-18): Node.js 22.23.3 oficial executado após conferir SHA-256; `@types/node` alinhado a `^22.20.5` e lockfile atualizado; `npm ci --no-audit --no-fund` concluído no runtime 22. Instalação global do Node.js 24 preservada. Testes e typecheck ficam para a tarefa 3, que introduz as primeiras fontes.
  - Situação inicial encaminhada antes da tarefa 3: somente hooks `.sample` encontrados, sem pre-commit ativo nem `core.hooksPath`; nenhuma deny list localizada. Situação final: hook solicitado pelo usuário criado e ativado localmente com `core.hooksPath=.githooks`; `git hook run pre-commit` aprovou typecheck e os 51 testes no Node.js 22. A deny list continua como decisão de configuração do agente/ambiente, registrada para revisão; não foi inventada uma política nem alterada configuração global. Nenhum commit foi criado.

- [x] 3. Definir o modelo e validar as entradas do domínio.
  - Dependências: 1, 2.
  - Escopo: criar `src/domain/task.ts` com Task, estados, filtros e schemas de criação e identificação, conforme as regras aprovadas. Incluir ValidationError em `src/domain/errors.ts`, sem referências a HTTP ou códigos de saída.
  - Pronto: testes de domínio verificam título ausente, tipo incorreto, espaços, limites e repetição conforme Q-2; estados/filtros válidos, campos extras, IDs inválidos e filtro omitido conforme Q-3. Domínio sem I/O e checks globais verdes. Cobertura de CA-1 e CA-8.
  - Evidência (2026-10-18): schemas, tipos inferidos e ValidationError criados em `src/domain/`. `npm run test`: 12 testes aprovados, nenhum ignorado; `npm run typecheck`: concluído sem erros, ambos sob Node.js 22.23.3. A cobertura desta tarefa valida entradas; criação de entidades, unicidade de IDs e mutações serão verificadas no service.
  - Correções verificadas: `types: ["node"]` explicitado no tsconfig; limite UTF-16 implementado com verificação explícita de `title.length`, pois a versão instalada do Zod mede `.max()` em pontos de código Unicode. O teste com emoji foi mantido e passou após a correção.
  - Registro histórico da primeira fatia (tarefas 1–3): naquele momento, HTTP e CLI ainda não estavam implementados. A conclusão posterior está nas tarefas 9–17.

- [x] 4. Criar a interface de store e as operações de inserção e consulta.
  - Dependências: 3; arquitetura de armazenamento aprovada em 1.
  - Escopo: iniciar `src/store/task-store.ts` e `src/store/in-memory-task-store.ts` com inserção, busca por ID e listagem. Ampliar a interface junto às operações da próxima tarefa, sem métodos fictícios.
  - Pronto: testes verificam inserção e consulta, coleção vazia, ausência de ID, isolamento entre instâncias e cópias defensivas que impedem modificar o armazenamento por meio dos objetos retornados.
  - Evidência: interface TaskStore, implementação InMemoryTaskStore e 9 testes de armazenamento criados em `src/store/`. `npm run test`: 21 testes aprovados no total, sem ignorados; `npm run typecheck`: sem erros, ambos no Node.js 22.23.3.
  - Contrato implementado: `insert` retorna true ao inserir e false em colisão de ID, sem sobrescrever dados; `getById` retorna cópia ou undefined; `list` retorna uma coleção com cópias independentes. Também são copiadas as entradas na inserção. Atualização e remoção permanecem na tarefa 5.

- [x] 5. Acrescentar atualização de estado e remoção à store.
  - Dependências: 4.
  - Escopo: ampliar a interface e a store com as operações exigidas para concluir e remover tarefas, mantendo um contrato consistente para IDs ausentes.
  - Pronto: testes verificam alteração de somente uma tarefa, preservação de título/ID, remoção, ausência após remoção e preservação das demais tarefas e das cópias defensivas. Cobertura de CA-6, CA-7 e CA-9 na persistência.
  - Evidência: TaskStore e InMemoryTaskStore ampliadas com `updateStatus` e `remove`; 7 testes acrescentados. `npm run test`: 28 testes aprovados, nenhum ignorado; `npm run typecheck`: sem erros, ambos no Node.js 22.23.3.
  - Contrato: `updateStatus` preserva ID/título, retorna uma cópia da tarefa atualizada ou undefined para ID ausente; `remove` retorna true ao remover e false para ID ausente ou já removido. Nenhuma dessas falhas altera outras tarefas. A tradução de ausência em erro de domínio será implementada no service, nas tarefas 7–8.

- [x] 6. Implementar criação e listagem no service.
  - Evidência: Service testado com criação, títulos repetidos, IDs distintos, colisões sem sobrescrita, filtros e coleções vazias.
  - Dependências: 4.
  - Escopo: iniciar `src/service/task-service.ts`, injetando store e gerador de identificadores. Criar tarefas abertas e filtrar por `all`, `open` e `done`, sem importar HTTP.
  - Pronto: testes verificam IDs distintos, estado inicial `open`, campos retornados, filtros e resultados vazios. Repetição de títulos e filtro omitido seguem as decisões aprovadas. Cobertura de CA-1 a CA-5.

- [x] 7. Implementar conclusão no service.
  - Evidência: Testes do service confirmam conclusão idempotente, preservação de ID/título e erro para tarefa ausente.
  - Dependências: 5, 6.
  - Escopo: concluir por ID, representar tarefa inexistente com TaskNotFoundError e tratar conclusão repetida conforme Q-3. Acrescentar erro específico somente se a regra aprovada o exigir.
  - Pronto: testes verificam mudança para `done`, preservação de ID/título, conclusão repetida, ID inexistente e ausência de alterações em outras tarefas. Cobertura de CA-6 e CA-9.

- [x] 8. Implementar remoção no service.
  - Evidência: Testes do service confirmam remoção de tarefas abertas/concluídas, repetição com erro e preservação das demais.
  - Dependências: 5, 6.
  - Escopo: remover por ID, respeitando os estados removíveis e o tratamento de ID inexistente aprovados.
  - Pronto: testes verificam remoção em cada estado permitido, tentativa com ID inexistente, repetição da remoção e preservação das demais tarefas. Cobertura de CA-7 e CA-9.

- [x] 9. Criar a infraestrutura HTTP e a tradução de erros.
  - Evidência: Testes HTTP reais cobrem 400/404/405/413/415/500, limites durante leitura fragmentada e ocultação de detalhes internos.
  - Dependências: 3, 7, 8.
  - Escopo: criar `src/http/server.ts` e `src/http/errors.ts`, com dependências injetadas, leitura limitada de corpo, validação de JSON/tipo de conteúdo e respostas de erro conforme o plano aprovado. Separar criação do servidor e início da escuta.
  - Pronto: testes HTTP verificam rota inexistente e conversão de falhas previsíveis e inesperadas, sem stack trace público. Testes da leitura de corpo verificam JSON inválido, tipo de conteúdo e excesso de tamanho, inclusive durante leitura em partes. Servidores de teste usam porta efêmera e são encerrados mesmo após falha.

- [x] 10. Expor criação e listagem por HTTP.
  - Evidência: POST e GET verificados em servidor real, incluindo filtros, entradas inválidas, parâmetros extras/repetidos e ausência de mutação nas falhas.
  - Dependências: 6, 9.
  - Escopo: iniciar `src/http/task-routes.ts` com `POST /tasks` e `GET /tasks`, validar entradas na fronteira e delegar ao service.
  - Pronto: testes com requisições reais verificam 201/200, conteúdo JSON, campos retornados, filtros, coleção vazia e rejeição de entradas, parâmetros extras/repetidos, JSON inválido e corpo excessivo sem mutação. Verificar 405 e métodos permitidos nas rotas implementadas. Cobertura de CA-1 a CA-5 e CA-8.

- [x] 11. Expor conclusão e remoção por HTTP.
  - Evidência: PATCH e DELETE verificados com ID inválido/inexistente, conclusão repetida, resposta 204 sem corpo e preservação de outras tarefas.
  - Dependências: 7, 8, 10.
  - Escopo: acrescentar `PATCH /tasks/:id/complete` e `DELETE /tasks/:id`, com validação de ID e tradução dos erros aprovados.
  - Pronto: testes reais verificam conclusão, remoção com 204 sem corpo, IDs inválidos/inexistentes, operações repetidas e métodos não permitidos. Verificar pelas listagens que outras tarefas foram preservadas. Cobertura de CA-6 a CA-9.

- [x] 12. Compor e iniciar a aplicação HTTP.
  - Evidência: Processo próprio inicia em porta efêmera, informa disponibilidade por IPC e encerra cooperativamente no Windows. npm run dev -- --port 0 também executado e encerrado após verificar requisições reais.
  - Dependências: 11.
  - Escopo: criar `src/index.ts` com a composição aprovada, gerador de IDs, configuração de escuta local e encerramento do servidor. Manter módulos de domínio/service livres de efeitos de inicialização.
  - Pronto: teste de integração inicia a aplicação em processo próprio, aguarda disponibilidade sem pausa fixa, executa uma operação real e encerra o processo sem recursos pendentes. O teste de encerramento deve funcionar no ambiente Windows do projeto. Registrar uma verificação do comando de desenvolvimento definido no projeto.

- [x] 13. Interpretar e validar argumentos da CLI.
  - Evidência: Parsing dos quatro comandos testado; teste em processo confirma que argumentos inválidos retornam código 2 e não enviam HTTP.
  - Dependências: 3.
  - Escopo: iniciar `src/cli.ts` com parsing dos comandos e opções aprovados, reutilizando schemas. Separar parsing e execução para permitir testes sem executar uma operação ao importar o módulo.
  - Pronto: testes verificam os quatro comandos, títulos com espaços, argumentos obrigatórios, opções extras/repetidas, IDs e filtros inválidos. Entradas inválidas são identificadas antes de qualquer operação de negócio. Cobertura de CA-8.

- [x] 14. Implementar o cliente de transporte da CLI.
  - Evidência: Cliente testado com métodos, caminhos, JSON, 204, erro de domínio, respostas malformadas, tempo limite e servidor indisponível.
  - Dependências: 11, 13; aprovação explícita da CLI cliente HTTP em 1.
  - Escopo: criar `src/cli/task-client.ts` com as chamadas dos contratos aprovados, endereço configurável e validação das respostas recebidas. Não criar store isolada se o servidor estiver indisponível.
  - Pronto: testes com servidor local verificam métodos, caminhos e conteúdo enviado, tratamento de 204, resposta de erro de domínio, JSON/resposta inesperada e servidor indisponível. Falha de transporte é distinta de falha de validação de argumentos.

- [x] 15. Conectar criação e listagem na CLI.
  - Evidência: CLI executada em processos reais: criação com espaços, filtros all/open/done, lista vazia, JSON em stdout, erros em stderr e códigos 0/1/2.
  - Dependências: 13, 14.
  - Escopo: ligar `create` e `list` ao cliente e implementar stdout/stderr e códigos de saída aprovados, sem duplicar regras do service.
  - Pronto: testes em processos reais verificam criação, filtros, lista vazia, título com espaços, JSON em stdout, erros em stderr e códigos 0/1/2 conforme o contrato. Argumentos rejeitados não enviam operações ao servidor. Cobertura de CA-1 a CA-5 e CA-8.

- [x] 16. Conectar conclusão e remoção na CLI.
  - Evidência: Processos reais verificam conclusão repetida, remoção, tarefa inexistente, ID inválido, falha de comunicação e preservação de outras tarefas.
  - Dependências: 15.
  - Escopo: ligar `complete` e `remove` ao cliente e apresentar os resultados previstos, incluindo a confirmação de remoção.
  - Pronto: testes em processos reais verificam sucesso, IDs inválidos/inexistentes, operações repetidas e falhas de comunicação, além da preservação das outras tarefas. Cobertura de CA-6 a CA-9.

- [x] 17. Verificar o ciclo completo entre HTTP e CLI e a duração dos dados.
  - Evidência: Ciclo CLI → HTTP → CLI passou; reinício do processo confirmou coleção vazia. Todos os servidores e processos de teste foram encerrados.
  - Dependências: 12, 16; composição final aprovada em 1.
  - Escopo: acrescentar testes ponta a ponta da integração entre interfaces e do comportamento de reinício, sem repetir todos os casos unitários.
  - Pronto: conforme o compartilhamento aprovado, criar pela CLI, consultar por HTTP, concluir por HTTP, verificar pela CLI, remover pela CLI e confirmar ausência por HTTP. Reiniciar a aplicação e comprovar a duração dos dados aprovada em Q-1. Fechar servidores e processos filhos; nenhuma dependência de ordem entre testes. Verificação integrada de RF-7 e CA-1 a CA-9.

- [x] 18. Documentar o uso e preparar a revisão da feature.
  - Evidência: README atualizado; exemplos HTTP do PowerShell e npm run --silent cli conferidos em instância temporária. Validação final: 51 testes aprovados, nenhum ignorado, e typecheck sem erros sob Node.js 22.23.3. Revisão humana final ainda não realizada.
  - Dependências: 17.
  - Escopo: atualizar o README com requisitos, execução HTTP/CLI, exemplos reais, filtros, erros, duração dos dados e dependência de servidor ativo quando aplicável. Conferir consistência entre documentação, spec e plano.
  - Pronto: exemplos conferidos em uma instância de teste sem afetar dados do usuário; evidências da última execução verde de testes e typecheck sob Node.js 22 registradas; pendências e limitações comunicadas para revisão humana. Não marcar revisão humana como realizada antes de recebê-la.
