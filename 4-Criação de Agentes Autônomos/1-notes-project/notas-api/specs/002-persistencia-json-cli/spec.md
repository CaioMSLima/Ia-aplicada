# Especificação 002 — Armazenamento de tarefas da CLI em JSON

Status: opção A confirmada pelo usuário após `/implementar 002`: CLI independente com JSON em disco. Decisões consolidadas para implementação.

Referências: [constituição](../constitution.md) e [feature 001](../001-gerenciamento-de-tarefas/spec.md).

## 1. Contexto/problema

O usuário deseja ajustar a linha de comando para salvar suas tarefas em um arquivo JSON. Atualmente, a CLI depende do servidor HTTP, compartilha a coleção dele e perde as tarefas quando esse servidor reinicia.

A CLI passa a funcionar sem servidor, com coleção própria em disco, preservada após fechar o terminal. A API mantém sua coleção volátil separada. Os detalhes técnicos estão no plano.

## 2. User Stories

- Como usuário da CLI, quero salvar minhas tarefas em JSON, para recuperar o estado registrado em comandos posteriores.
- Como usuário da CLI, quero que criação, conclusão e remoção atualizem os dados salvos, para que a próxima listagem reflita minhas alterações.
- Como usuário da CLI, quero receber um erro claro quando meus dados não puderem ser lidos ou salvos, para não acreditar que uma alteração foi preservada quando ela falhou.
- Como usuário da CLI, quero manter os comandos e filtros já conhecidos, para continuar gerenciando minhas tarefas sem reaprender as operações.

## 3. Requisitos funcionais

- **RF-1:** A CLI deve oferecer criação, listagem com `all`/`open`/`done`, conclusão e remoção usando a coleção associada ao armazenamento JSON definido nesta feature.
- **RF-2:** O sistema deve preservar identificador, título e estado das tarefas ao salvar e recuperar a coleção. As regras de título, filtros, conclusão repetida e remoção da feature 001 devem continuar válidas.
- **RF-3:** Uma criação, conclusão ou remoção só deve ser comunicada como bem-sucedida quando sua alteração tiver sido salva com sucesso. Listagens não devem alterar a coleção.
- **RF-4:** Na ausência de dados previamente salvos, o sistema deve permitir iniciar uma coleção vazia e salvar a primeira tarefa válida. Falha ao acessar dados existentes não deve ser tratada como coleção vazia.
- **RF-5:** O sistema deve validar os dados recuperados antes de utilizá-los como tarefas. JSON inválido ou conteúdo incompatível deve gerar erro claro, sem apagar ou substituir automaticamente os dados existentes.
- **RF-6:** Falhas previsíveis de leitura ou gravação devem ser comunicadas pela CLI, sem mensagem de sucesso e sem descarte intencional dos dados anteriormente salvos. Entradas rejeitadas não devem alterar a coleção salva.
- **RF-7:** As tarefas da CLI e suas alterações devem permanecer salvas após encerrar comandos, fechar o terminal e reiniciar a aplicação.
- **RF-8:** A CLI deve operar sem servidor HTTP, com sua coleção JSON independente; operações da CLI não modificam a coleção da API e vice-versa.

## 4. Critérios de aceite em EARS

Os critérios abaixo se aplicam à CLI independente.

- **CA-1 (RF-1, RF-2, RF-3):** Quando o usuário criar uma tarefa válida pela CLI e a gravação tiver sucesso, o sistema deve retornar uma tarefa aberta com identificador único e disponibilizá-la em uma invocação posterior de listagem.
- **CA-2 (RF-1, RF-2):** Quando o usuário listar tarefas salvas com `all`, `open` ou `done`, o sistema deve retornar somente os itens correspondentes, preservando identificador, título e estado; a omissão do filtro deve equivaler a `all`.
- **CA-3 (RF-2, RF-3):** Quando o usuário concluir uma tarefa e a gravação tiver sucesso, o sistema deve apresentar seu estado `done` nas consultas posteriores, preservando seu identificador, título e as demais tarefas.
- **CA-4 (RF-2, RF-3):** Quando o usuário remover uma tarefa e a gravação tiver sucesso, o sistema deve omiti-la das consultas posteriores e preservar as demais tarefas.
- **CA-5 (RF-4):** Quando não houver arquivo de dados previamente criado, o sistema deve apresentar uma coleção vazia e permitir salvar a primeira tarefa válida.
- **CA-6 (RF-5):** Quando os dados existentes contiverem JSON inválido ou tarefas incompatíveis com as regras de domínio, o sistema deve informar o problema e manter o conteúdo existente sem substituí-lo por uma coleção vazia.
- **CA-7 (RF-3, RF-6):** Quando a leitura ou gravação falhar, o sistema deve apresentar erro na CLI e não afirmar que a operação foi concluída ou salva.
- **CA-8 (RF-2, RF-6):** Quando um comando contiver entrada inválida ou tentar concluir/remover tarefa inexistente, o sistema deve rejeitá-lo sem alterar os dados salvos.
- **CA-9 (RF-7):** Quando o usuário reiniciar a aplicação após salvar alterações, o sistema deve recuperar a coleção com as criações, conclusões e remoções anteriormente confirmadas.
- **CA-10 (RF-8):** Quando o servidor HTTP estiver desligado, o sistema deve permitir executar as operações da CLI sobre sua coleção JSON; essas operações não devem modificar a coleção da API.


## 5. Fora de escopo

- Novos campos de tarefa, edição de título, reabertura e operações em lote.
- Interface gráfica, autenticação e sincronização em nuvem.
- Importação ou exportação manual de coleções como funcionalidade adicional.
- Escolha de bibliotecas, organização de arquivos de código, formato interno do armazenamento e mecanismos de persistência nesta fase.
- Plano técnico, divisão em tarefas e implementação antes da revisão desta especificação.

## 6. Decisões confirmadas

O usuário escolheu **A**: JSON em disco e CLI independente, sem servidor. Q-1 e Q-2 estão resolvidas. A API permanece em memória.

Para a CLI, esta spec substitui RF-7 e CA-17/CA-18 da feature 001 quanto ao compartilhamento e à volatilidade; as demais regras de negócio permanecem. A API continua perdendo sua coleção no reinício. O plano prevê `--data-file` e rejeição explícita de `--base-url` na CLI.
