---
mode: agent
description: Quebra o plano em tarefas pequenas, ordenadas e testáveis.
---

Gere as tarefas da feature indicada após o comando.

## Identificação da feature

- Localize a pasta `specs/<NNN>-<slug>/` pelo número informado. Normalize números curtos para três dígitos: 1 corresponde a 001.
- Aceite também caminho da pasta ou de um artefato dentro dela; extraia número e slug da pasta da feature.
- Sem argumento, use a última feature indicada na conversa somente se não houver ambiguidade.
- Se a feature não existir, houver múltiplas candidatas ou número e caminho conflitarem, pergunte antes de alterar arquivos.
- Leia `spec.md` da feature e a constituição global `specs/constitution.md`. Nunca trate a constituição ou documentos de checklists como especificação.
- Preserve número, slug e progresso existente. Atualize arquivos no lugar, sem duplicatas e sem alterar outras features.
- Use links relativos entre artefatos: `./spec.md`, `./plan.md`, `./tasks.md`, `../constitution.md`. Em checklists, use `../spec.md`, `../plan.md`, `../tasks.md` e `../../constitution.md`.
- Atualize `checklists/requirements.md` com verificações efetivamente realizadas e pendências. Não marque revisão humana automaticamente.

## Regras

- Leia também `plan.md` da mesma feature. Se estiver ausente, pergunte antes de criar as tarefas.
- Crie ou atualize `tasks.md`, com links para `./spec.md` e `./plan.md`.
- Cada tarefa começa com `- [ ] `, seguida de número e descrição; deve caber em um commit e declarar dependências e critério verificável de pronto.
- Ordene por depend?ncia e preserve marcações de conclusão existentes.
- Registre tarefas bloqueadas sem inventar contratos ausentes.
- Não implemente. Respeite a revisão humana entre as fases.

Exemplo: `/tarefas 3` lê `spec.md` e `plan.md` em `specs/003-persistencia-operacoes-sqlite/` e escreve `tasks.md` nessa pasta.

## Documentos complementares

Leia research.md, data-model.md, contracts/README.md e quickstart.md da feature quando presentes. Inclua tarefas de atualizacao e validacao desses documentos e do example.ts quando existir. Pendencias desses documentos devem aparecer nas dependencias das tarefas. Nao invente contratos para preencher lacunas.
