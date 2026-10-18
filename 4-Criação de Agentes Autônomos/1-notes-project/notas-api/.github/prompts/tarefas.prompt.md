---
mode: agent
description: Quebra o plano em tarefas pequenas, ordenadas e testáveis.
---

Gere o arquivo de tarefas da feature indicada (o texto após o comando é o número ou caminho).

## Identificação da feature e nome do arquivo

- Use o número informado após o comando para localizar a spec correspondente em `specs/`. Normalize números curtos para três dígitos: `1` corresponde a `001`.
- Se for informado o caminho da spec ou do plano, extraia o número e o slug do nome do arquivo, removendo o sufixo `-plan` quando necessário.
- Se nenhum argumento for informado, use a feature anteriormente especificada ou planejada na conversa, somente quando ela estiver identificada sem ambiguidade.
- Localize a spec `<NNN>-<slug>.md` e o plano `<NNN>-<slug>-plan.md` na mesma pasta. Não confunda a constituição ou arquivos terminados em `-plan.md` ou `-task.md` com specs.
- Preserve o número e o slug da feature. Não gere uma nova numeração para o arquivo de tarefas.
- Crie `<NNN>-<slug>-task.md` na mesma pasta da spec e do plano. Não use o nome genérico `task.md`.
- Se a spec ou o plano não existir, houver mais de uma candidata ou o número informado conflitar com o caminho, pergunte antes de criar ou alterar arquivos. Não associe automaticamente um `plan.md` genérico à feature.
- Se o arquivo de tarefas correspondente já existir, atualize esse arquivo, mantendo seu nome e o progresso das tarefas já concluídas, sem criar duplicatas. Não altere artefatos de outras features.

Exemplo: `/tarefas 001` deve ler `specs/001-gerenciamento-de-tarefas.md` e `specs/001-gerenciamento-de-tarefas-plan.md` e gerar `specs/001-gerenciamento-de-tarefas-task.md`.

## Regras

- Leia a spec e o plano identificados para a mesma feature.
- Inclua no arquivo de tarefas links relativos para a spec e o plano de origem.
- Crie uma lista de tarefas numeradas. Cada tarefa deve:
  - Ser pequena o suficiente para um único commit.
  - Ter um critério claro de "pronto" (ex.: o teste X passa).
  - Declarar dependências, quando houver.
  - Começar com `- [ ] `, seguido do número e da descrição da tarefa (ex.: `- [ ] 1. Descrição da tarefa`), para marcarmos o progresso.
- Ordene as tarefas por dependência.
- Não implemente nada.
