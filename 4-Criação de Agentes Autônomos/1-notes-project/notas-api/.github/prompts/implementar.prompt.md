---
mode: agent
description: Implemente as tarefas pendentes uma por uma, com testes.
---

Implemente as tarefas pendentes da feature indicada após o comando.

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

- Leia também `plan.md` e `tasks.md` da mesma pasta. Se estiverem ausentes, pergunte antes de implementar.
- Confirme que as revisóes humanas exigidas foram autorizadas na conversa; não solicite novamente autorização j? fornecida.
- Escolha a pr?xima tarefa pendente cujas dependências estejam resolvidas.
- Implemente seguindo o plano, a constituição e as instruções do projeto.
- Escreva ou atualize testes de lêgica e execute `npm test` e `npm run typecheck` na raiz efetiva do package.json.
- Marque a tarefa conclu?da apenas após validar seu critério de pronto e obter testes e typecheck verdes.
- Atualize o progresso em `tasks.md` e as evid?ncias no checklist. Pare ao concluir uma fatia coesa e pe?a revisão, salvo autorização j? dada para continuar.
- Nunca desative verificações para passar. Se a spec estiver errada ou faltar uma depend?ncia indispensóvel, registre o bloqueio e informe o usu?rio.

Exemplo: `/implementar 3` usa `specs/003-persistencia-operacoes-sqlite/tasks.md` e os demais artefatos da mesma pasta.

## Documentos complementares

Consulte research.md, data-model.md, contracts/README.md e quickstart.md da feature. Mantenha-os coerentes com mudancas autorizadas. Valide exemplos executaveis quando existirem; nao apresente exemplos documentais como funcionalidade implementada.
