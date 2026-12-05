---
mode: agent
description: Criar a especificação (o QUE e por quê) de uma feature, sem código.
---

Escreva uma ESPECIFICAÇÃO para a feature descrita a seguir.

## Regras

- Leia `specs/constitution.md` e respeite todos os princípios.
- Não escreva código nem decisões de implementação.
- Crie `specs/<NNN>-<slug>/spec.md`, usando o próximo número livre entre as pastas de features, com os seguintes tópicos:
  1. Contexto/problema.
  2. User Stories: "Como <papel>, quero <objetivo>, para <benefício>".
  3. Requisitos funcionais numerados (RF-1, RF-2, ...).
  4. Critérios de aceite em EARS: "Quando <evento>, o sistema deve <resposta esperada>".
  5. Fora de escopo.
  6. Questões em aberto.
- Se algo estiver ambíguo, PERGUNTE antes de finalizar.
- Crie ou atualize `specs/<NNN>-<slug>/checklists/requirements.md` com verificações de clareza, completude, critérios de aceite, escopo, pendências e revisão humana. Marque apenas verificações efetivamente realizadas e registre bloqueios; não presuma aprovação humana.
- Use links relativos: a constituição fica em `../constitution.md`; plano e tarefas ficam em `./plan.md` e `./tasks.md`. Preserve `specs/constitution.md` como documento global.

- Na fase de planejamento, os detalhes ficam em research.md, data-model.md, contracts/README.md e quickstart.md da mesma feature. example.ts e opcional, quando util; nao antecipar decisoes tecnicas na especificacao.
