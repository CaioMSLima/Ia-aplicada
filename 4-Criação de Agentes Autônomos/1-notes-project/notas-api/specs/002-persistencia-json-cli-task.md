# Tarefas — Feature 002: armazenamento JSON da CLI

Spec: [002-persistencia-json-cli.md](./002-persistencia-json-cli.md).
Plano: [002-persistencia-json-cli-plan.md](./002-persistencia-json-cli-plan.md).
Princípios: [constitution.md](./constitution.md).

Status: 15 tarefas concluídas para a opção A confirmada pelo usuário. CLI independente com JSON em disco; revisão humana final pendente.

A tarefa 1 registra a escolha por JSON em disco e CLI independente. As demais implementam essa decisão; a API permanece em memória.

Cada item deve caber em um commit e incluir os testes da lógica introduzida. Ao concluir tarefas de código, executar `npm run test` e `npm run typecheck` sob Node.js 22; só marcar após o critério de pronto e os checks passarem. Não criar commits automaticamente. Testes devem usar arquivos e diretórios temporários próprios, sem tocar nos dados reais do usuário. Não desativar testes para acomodar a mudança; alterar expectativas antigas apenas quando substituídas pela spec 002 consolidada.

- [x] 1. Resolver as decisões de produto e consolidar os artefatos 002.
  - Evidência: resposta "a" do usuário; spec e plano consolidados antes de implementar. Q-1 e Q-2 resolvidas.
  - Dependências: nenhuma.
  - Escopo: consolidar JSON em disco e CLI independente, com `--data-file` e rejeição de `--base-url`, preservando a API em memória.
  - Pronto: respostas registradas, spec e plano consistentes, somente um comportamento de armazenamento definido e revisão humana registrada. Não apresentar decisões ainda pendentes como aprovadas. Tarefa documental; não requer testes de código.

- [x] 2. Adaptar o contrato de armazenamento e seus consumidores para operações assíncronas.
  - Evidência: Regressões em memória aprovadas; teste HTTP confirma espera da remoção assíncrona e resposta 500 na rejeição.
  - Dependências: 1, com persistência em disco confirmada.
  - Escopo: alterar TaskStore e InMemoryTaskStore para Promise; atualizar TaskService, adaptadores e testes afetados para aguardar os resultados. Manter a composição em memória nesta tarefa. Fazer a migração de assinaturas e consumidores em um único commit coerente, sem introduzir armazenamento JSON junto.
  - Pronto: regressões da feature 001 passam; teste com store controlada confirma que HTTP aguarda uma mutação pendente antes de responder, inclusive DELETE, e trata rejeições sem sucesso antecipado. Domínio/service não passam a importar filesystem ou HTTP.

- [x] 3. Definir o documento JSON e os erros de armazenamento.
  - Evidência: Schema testado com versão, campos extras, IDs únicos e títulos canônicos; erros de domínio sem I/O.
  - Dependências: 1.
  - Escopo: criar o schema puro do arquivo com `version: 1`, array de tarefas e IDs únicos. Validar títulos canônicos sem normalização silenciosa. Acrescentar StorageReadError, StorageWriteError, StorageFormatError e StorageBusyError conforme o plano consolidado.
  - Pronto: testes aceitam documento válido e coleção vazia e rejeitam versão desconhecida, campos extras, IDs inválidos/duplicados, títulos inválidos/não canônicos e estados desconhecidos. Erros não dependem de filesystem ou protocolos. Cobertura de RF-2 e RF-5.

- [x] 4. Implementar leitura e validação do arquivo de tarefas.
  - Evidência: Testes distinguem ausência, arquivo vazio/corrompido, diretório e erro de leitura, preservando o conteúdo.
  - Dependências: 3.
  - Escopo: iniciar a camada de arquivo com leitura assíncrona, parse de JSON e validação. Tratar somente a ausência do arquivo de dados como coleção vazia. Permitir injeção de falhas de I/O para testes portáveis.
  - Pronto: testes distinguem ausência, arquivo vazio, JSON inválido, conteúdo incompatível, diretório no lugar do arquivo e falha de leitura. Nenhum cenário de leitura cria, corrige ou sobrescreve o arquivo. Conteúdo inválido permanece idêntico. Cobertura de CA-5 a CA-7.

- [x] 5. Implementar exclusividade para alterações no arquivo.
  - Evidência: Lock existente preservado, conflito explícito e liberação após operações; exclusividade confirmada entre processos.
  - Dependências: 3, 4.
  - Escopo: acrescentar aquisição exclusiva e liberação do lock no caminho normalizado, com limpeza limitada ao lock da operação. Preparar o diretório quando uma mutação válida exigir, sem criar arquivos durante listagens.
  - Pronto: testes verificam aquisição, conflito com StorageBusyError, liberação após sucesso/falha e preservação de lock preexistente. Não há espera indefinida, remoção de lock alheio ou recuperação automática de lock órfão.

- [x] 6. Implementar gravação por temporário e substituição do destino.
  - Evidência: Falhas injetadas na criação do temporário, escrita, sincronização e renomeação preservam o destino e limpam temporários próprios.
  - Dependências: 4, 5.
  - Escopo: gravar o documento completo em temporário exclusivo no mesmo diretório, sincronizar, fechar e substituir o destino por renomeação. Integrar o limite de exclusividade da operação de leitura/alteração/gravação. Limpar somente temporários próprios, preservando a falha original.
  - Pronto: testes confirmam primeira gravação e substituição de arquivo existente. Falhas injetadas na criação do temporário, escrita, sincronização e renomeação retornam erro e preservam o destino anterior. A implementação não apaga o destino para tentar contornar falha no Windows. Cobertura de RF-3 e RF-6.

- [x] 7. Implementar inserção e consultas da store JSON.
  - Evidência: Inserção, colisão, recuperação em nova instância, cópias defensivas e leitura sem criar arquivos verificadas.
  - Dependências: 2, 6.
  - Escopo: iniciar JsonTaskStore com `insert`, `getById` e `list`, delegando I/O à camada de arquivo. Ler a coleção atual sob exclusividade antes de inserir. Implementar a classe por etapas, sem métodos fictícios; declarar aderência à interface completa somente na tarefa 8.
  - Pronto: testes verificam coleção ausente/vazia, inserção, nova instância recuperando os dados, colisão de ID sem sobrescrita, títulos repetidos, cópias defensivas e listagem sem escrita. Entrada inválida não é salva. Cobertura de CA-1, CA-2 e CA-5 na persistência.

- [x] 8. Implementar conclusão e remoção na store JSON.
  - Evidência: Conclusão e remoção persistidas; operações sem alteração não regravam; demais tarefas preservadas.
  - Dependências: 7.
  - Escopo: acrescentar `updateStatus` e `remove`, completando TaskStore. Preservar os contratos para ID ausente e operações repetidas. Não manter cache que esconda alterações confirmadas por outra instância.
  - Pronto: testes em novas instâncias confirmam conclusão persistida, remoção de abertas/concluídas, preservação das demais tarefas e de ID/título. Conclusão repetida não regrava desnecessariamente; ID ausente e remoção repetida não alteram o arquivo. Cobertura de CA-3, CA-4 e CA-8 na store.

- [x] 9. Verificar o service com persistência real e falhas de armazenamento.
  - Evidência: Service testado com JSON real, filtros, normalização, entradas inválidas, IDs ausentes e propagação de erro de ocupado.
  - Dependências: 8.
  - Escopo: exercitar o service existente com JsonTaskStore, incluindo validação antes de mutações, tratamento de IDs e propagação de falhas assíncronas. Corrigir integração se necessário, mantendo as regras no service.
  - Pronto: testes verificam filtros, IDs distintos, conclusão idempotente, remoção e ausência de gravação para comandos inválidos ou IDs inexistentes. Falhas de persistência rejeitam a operação e o estado anterior continua legível. Nenhuma duplicação de regra de negócio na CLI ou na camada de arquivo. Cobertura de CA-1 a CA-4 e CA-7/CA-8.

- [x] 10. Configurar e validar o caminho do arquivo no adaptador escolhido.
  - Evidência: Testes de caminhos absolutos/relativos, espaços, opções inválidas e byte nulo; arquivo padrão estável após mudar o diretório.
  - Dependências: 1, 3.
  - Escopo: acrescentar `--data-file` à CLI, rejeitar `--base-url`, ancorar arquivo padrão na aplicação e resolver caminhos personalizados relativos ao diretório de execução.
  - Pronto: testes cobrem caminho padrão, absoluto e relativo, diretório de execução diferente, espaços, valor ausente/vazio e opção repetida. Parsing não executa I/O. A normalização produz um caminho consistente para dados e lock; acesso inválido permanece erro de armazenamento, não de parsing.

- [x] 11. Compor o modo persistente selecionado.
  - Evidência: Quatro comandos executados em processos reais sem servidor; API mantém coleção independente em memória.
  - Dependências: 9, 10.
  - Escopo: ligar os quatro comandos ao service com JsonTaskStore, mantendo API em memória e sem sincronização ou migração automática.
  - Pronto: teste de integração comprova criação, listagem, conclusão e remoção na composição escolhida, com os formatos de sucesso preservados e arquivo efetivamente salvo. A CLI não emite sucesso antes da persistência. As expectativas de integração da feature 001 são ajustadas somente conforme a decisão aprovada.

- [x] 12. Traduzir falhas de armazenamento nas interfaces.
  - Evidência: Processos reais confirmam stdout vazio e saída 1 para falhas de formato/leitura/escrita/lock e saída 2 para argumentos inválidos.
  - Dependências: 11.
  - Escopo: traduzir falhas para JSON em stderr e saída 1; preservar saída 2 para argumentos inválidos e contratos HTTP existentes.
  - Pronto: testes verificam erro em stderr, stdout vazio e ausência de sucesso para arquivo inválido, leitura/gravação falha e lock ocupado. O destino anterior permanece intacto em falhas de gravação. Cobertura de CA-6 e CA-7.

- [x] 13. Verificar concorrência e interrupção entre processos.
  - Evidência: Processos concorrentes não perdem alterações; interrupção antes da substituição preserva o destino e o lock órfão.
  - Dependências: 8, 12.
  - Escopo: acrescentar testes com processos cooperantes acessando o mesmo arquivo, sincronizados por eventos. Exercitar conflito de lock e interrupção antes da substituição do destino, sem atingir arquivos reais.
  - Pronto: nenhuma atualização confirmada é perdida; o concorrente termina com sucesso após exclusividade ou erro explícito de ocupado. Interrupção controlada antes da substituição preserva o JSON anterior. Lock órfão não é apagado automaticamente e gera erro claro. Processos filhos são encerrados e seus términos aguardados, inclusive no Windows.

- [x] 14. Verificar o ciclo completo e a recuperação após reinício.
  - Evidência: Estado recuperado entre processos, tarefas removidas permanecem ausentes e reinício da API não apaga a coleção CLI.
  - Dependências: 12, 13.
  - Escopo: executar a CLI em processos independentes sem servidor, confirmar persistência e separação da API, incluindo tarefas preservadas e removidas.
  - Pronto: alterações confirmadas sobrevivem à nova execução, sem ressuscitar tarefas removidas. Arquivo padrão é estável e arquivo personalizado é respeitado. Cobertura de CA-9 e CA-10. Todos os servidores/processos e diretórios temporários têm limpeza restrita e verificada.

- [x] 15. Documentar o uso, proteger dados locais do versionamento e registrar a validação final.
  - Evidência: Exemplos npm conferidos em diretório temporário; ignore protege dados/locks/temporários e mantém fixtures visíveis. Pre-commit: 65 testes e typecheck aprovados.
  - Dependências: 14.
  - Escopo: atualizar README com comandos reais do modo escolhido, caminho padrão/configurável, duração dos dados, compatibilidade, erros e recuperação manual de lock órfão. Ignorar dados gerados, temporários e locks do diretório padrão sem esconder fixtures. Preservar o pre-commit e registrar a pendência separada da deny list, sem inventar política nesta feature.
  - Pronto: exemplos conferidos em ambiente temporário; verificação de ignore demonstra que dados gerados não entram no versionamento e fixtures continuam disponíveis. `npm run test` e `npm run typecheck` passam sob Node.js 22, com resultados registrados. Spec, plano, tarefas e README descrevem somente o modo aprovado. Limitações e revisão humana final pendente são comunicadas sem declarar uma revisão ainda não realizada.

Validação final: `git hook run pre-commit` concluiu typecheck e 65 testes, com zero falhas/ignorados, sob Node.js 22.23.3. Nenhum commit criado; revisão humana final ainda não realizada. Artefatos da feature 001 preservados como histórico.
