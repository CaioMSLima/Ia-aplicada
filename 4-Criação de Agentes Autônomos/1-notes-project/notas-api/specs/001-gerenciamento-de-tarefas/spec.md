# Especificação 001 — Gerenciamento de tarefas

Status: regras de Q-1, Q-2 e Q-3 aprovadas pelo usuário em 2026-10-18 ("sim para todas"); especificação consolidada para implementação por fatias revisáveis.

## 1. Contexto/problema

O usuário precisa registrar tarefas, consultar pendências e atividades concluídas, concluir tarefas e remover aquelas que não deseja manter. Essas operações devem estar disponíveis por HTTP e pela interface de linha de comando (CLI), com regras de negócio consistentes.

Esta especificação descreve o comportamento esperado e respeita a [constituição do projeto](../constitution.md). Decisões técnicas serão tratadas na fase de planejamento.

## 2. User Stories

- Como usuário, quero criar uma tarefa com um título, para registrar uma atividade que preciso realizar.
- Como usuário, quero listar todas as tarefas ou filtrar pelas abertas e concluídas, para acompanhar meu trabalho.
- Como usuário, quero concluir uma tarefa, para indicar que a atividade foi realizada.
- Como usuário, quero remover uma tarefa, para retirar atividades que não desejo manter.
- Como usuário, quero realizar essas operações por HTTP e CLI, para escolher a interface mais conveniente.

## 3. Requisitos funcionais

- **RF-1:** O sistema deve permitir criar uma tarefa com título textual obrigatório, removendo espaços nas extremidades antes de validar o tamanho de 1 a 120 caracteres. Títulos repetidos são permitidos.
- **RF-2:** Cada tarefa criada deve possuir um identificador único, um título e um estado inicial aberto (`open`).
- **RF-3:** O sistema deve permitir listar tarefas com os filtros `all` (todas), `open` (abertas) e `done` (concluídas). A ausência do filtro equivale a `all`; filtro vazio ou inválido deve ser rejeitado.
- **RF-4:** Cada tarefa apresentada na criação ou listagem deve informar seu identificador, título e estado.
- **RF-5:** O sistema deve permitir concluir uma tarefa aberta pelo identificador, alterando seu estado para concluído (`done`) e preservando seu identificador e título. Concluir uma tarefa já concluída retorna sucesso sem alterações.
- **RF-6:** O sistema deve permitir remover definitivamente uma tarefa aberta ou concluída pelo identificador. Uma remoção bem-sucedida deve fazer com que a tarefa deixe de aparecer nas listagens.
- **RF-7:** Criação, listagem, conclusão e remoção devem estar disponíveis por HTTP e CLI, com as mesmas regras de negócio e a mesma coleção de tarefas. As tarefas não são preservadas após reiniciar o servidor.
- **RF-8:** O sistema deve validar as entradas externas e comunicar falhas previsíveis de maneira clara pela interface utilizada, sem alterar tarefas quando uma operação for rejeitada.
- **RF-9:** As operações de conclusão e remoção devem afetar somente a tarefa identificada, preservando as demais.
- **RF-10:** Concluir ou remover uma tarefa inexistente deve retornar erro claro, sem alterar a coleção. Repetir a remoção de uma tarefa já excluída tem o mesmo resultado.

## 4. Critérios de aceite em EARS

Os critérios abaixo devem ser verificáveis tanto por HTTP quanto pela CLI.

- **CA-1 (RF-1, RF-2, RF-4):** Quando o usuário criar uma tarefa com um título válido, o sistema deve disponibilizar uma nova tarefa com identificador único, título informado conforme as regras aprovadas e estado `open`.
- **CA-2 (RF-3, RF-4):** Quando o usuário listar tarefas com o filtro `all`, o sistema deve apresentar todas as tarefas disponíveis, incluindo abertas e concluídas, com identificador, título e estado.
- **CA-3 (RF-3):** Quando o usuário listar tarefas com o filtro `open`, o sistema deve apresentar somente tarefas abertas.
- **CA-4 (RF-3):** Quando o usuário listar tarefas com o filtro `done`, o sistema deve apresentar somente tarefas concluídas.
- **CA-5 (RF-3):** Quando não houver tarefas correspondentes ao filtro selecionado, o sistema deve retornar uma listagem vazia com sucesso.
- **CA-6 (RF-5):** Quando o usuário concluir uma tarefa aberta existente, o sistema deve alterar seu estado para `done`, preservar seu identificador e título, incluí-la nas listagens `done` e excluí-la das listagens `open`.
- **CA-7 (RF-6):** Quando uma tarefa for removida com sucesso, o sistema deve excluí-la das listagens subsequentes.
- **CA-8 (RF-8):** Quando uma entrada violar as regras de validação aprovadas, o sistema deve comunicar o motivo da rejeição sem alterar as tarefas existentes nem criar uma nova tarefa.
- **CA-9 (RF-9):** Quando o usuário concluir ou remover uma tarefa com sucesso, o sistema deve preservar todas as outras tarefas.
- **CA-10 (RF-1):** Quando o título contiver espaços nas extremidades, o sistema deve removê-los antes de validar o tamanho e armazenar o texto, preservando espaços internos.
- **CA-11 (RF-1, RF-8):** Quando o título estiver ausente, não for textual ou ficar vazio ou acima do limite após aparar espaços, o sistema deve rejeitar a criação sem alterar a coleção.
- **CA-12 (RF-1):** Quando o usuário criar duas tarefas com o mesmo título válido, o sistema deve aceitar ambas com identificadores distintos.
- **CA-13 (RF-3):** Quando o filtro for omitido, o sistema deve listar todas as tarefas; quando for informado um filtro vazio ou desconhecido, o sistema deve retornar erro claro.
- **CA-14 (RF-5):** Quando o usuário concluir uma tarefa já concluída, o sistema deve retornar sucesso com a mesma tarefa, sem alterações.
- **CA-15 (RF-6):** Quando o usuário remover uma tarefa existente, aberta ou concluída, o sistema deve excluí-la definitivamente.
- **CA-16 (RF-10):** Quando o usuário tentar concluir ou remover um identificador inexistente, inclusive repetir uma remoção, o sistema deve retornar erro claro sem alterar as demais tarefas.
- **CA-17 (RF-7):** Quando uma tarefa for criada, concluída ou removida por uma das interfaces, a outra deve refletir a mesma alteração enquanto o servidor estiver em execução.
- **CA-18 (RF-7):** Quando o servidor for reiniciado, o sistema deve iniciar com a coleção de tarefas vazia.

## 5. Fora de escopo

- Edição do título e reabertura de tarefas concluídas.
- Descrições, prazos, prioridades, etiquetas, subtarefas e anexos.
- Busca por texto, paginação e ordenação configurável.
- Operações em lote.
- Interface gráfica, notificações e lembretes.
- Contas de usuário, autenticação e permissões por usuário.
- Código, decisões de implementação, plano técnico e divisão em tarefas nesta fase.

## 6. Questões em aberto

Nenhuma questão de produto pendente. Decisões confirmadas pelo usuário em 2026-10-18:

- **Q-1 resolvida:** coleção compartilhada, volátil; a CLI acessa o servidor por HTTP e o reinício do servidor apaga as tarefas.
- **Q-2 resolvida:** título obrigatório de 1 a 120 caracteres após aparar espaços nas extremidades, com títulos repetidos permitidos. O plano explicita a métrica técnica de tamanho.
- **Q-3 resolvida:** filtro padrão `all`, conclusão repetida com sucesso, remoção definitiva de abertas e concluídas e erro para ID inexistente ou filtro inválido.

O usuário autorizou a implementação. A revisão continua ocorrendo ao concluir cada fatia coesa.
