---
mode: agent
description: Implemente as tarefas pendentes uma por uma, com testes.
---

Implemente as tarefas de `task.md` da feature indicada (texto após o comando).

Uma tarefa por vez:

1. Escolha a próxima tarefa `- [ ]` cujas dependências já estejam prontas.
2. Implemente seguindo o `plan.md`, as instruções do projeto e a constituição (`specs/constitution.md`).
3. Escreva/atualize testes e rode `npm run test` e `npm run typecheck`.
4. Só marque `- [x]` quando os testes e a checagem de tipos estiverem verdes.
5. Pare ao concluir uma fatia coesa e peça revisão.

Nunca desative testes ou a checagem de tipos para "passar". Se a spec estiver errada, pare e avise.
