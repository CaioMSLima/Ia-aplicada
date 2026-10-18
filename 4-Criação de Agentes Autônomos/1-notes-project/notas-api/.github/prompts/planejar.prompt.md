---
mode: agent
description: Gere o plano técnico (COMO) a partir de uma spec existente.
---

Gere o PLANO TÉCNICO da feature indicada (o texto após o comando é o número ou caminho).

## Identificação da feature e nome do arquivo

- Use o número informado após o comando para localizar a spec correspondente em `specs/`. Normalize números curtos para três dígitos: `1` corresponde a `001`.
- Se for informado um caminho, leia a spec nesse caminho e extraia o número e o slug do nome do arquivo.
- Se nenhum argumento for informado, use a spec anteriormente criada ou indicada na conversa, somente quando ela estiver identificada sem ambiguidade.
- A spec segue o padrão `<NNN>-<slug>.md`. Não confunda a constituição, arquivos terminados em `-plan.md` ou `-task.md` com specs.
- Preserve o número e o slug da spec encontrada. Não gere uma nova numeração para o plano.
- Crie `<NNN>-<slug>-plan.md` na mesma pasta da spec. Não use o nome genérico `plan.md`.
- Se a spec não existir, houver mais de uma candidata ou o número informado conflitar com o caminho, pergunte antes de criar ou alterar arquivos.
- Se o plano correspondente já existir, atualize esse arquivo, mantendo seu nome e sem criar duplicatas. Não altere artefatos de outras features.

Exemplo: `/planejar 001` deve ler `specs/001-gerenciamento-de-tarefas.md` e gerar `specs/001-gerenciamento-de-tarefas-plan.md`.

## Regras

- Leia a spec identificada e a `specs/constitution.md`.
- Inclua no plano um link relativo para a spec de origem.
- O plano deve conter:
  1. Arquitetura — camadas/arquivos criados ou alterados (HTTP/CLI -> Service -> Store).
  2. Modelos de dados — tipos e schemas Zod.
  3. Contratos — rotas HTTP e/ou comandos CLI, com entrada/saída.
  4. Decisões e trade-offs.
  5. Estratégia de testes (`node:test`).
- Não implemente nada ainda. Aponte riscos e pontos que precisam de decisão humana.
