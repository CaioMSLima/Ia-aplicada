---
mode: agent
description: Gere o plano técnico (COMO) a partir de uma spec existente.
---

Gere o plano técnico da feature indicada após o comando.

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

- Crie ou atualize `plan.md` na pasta da feature, incluindo link para `./spec.md`.
- Inclua arquitetura e arquivos afetados, modelos de dados e schemas Zod, contratos de entrada/saída, decisões e trade-offs, riscos e estratégia de testes com node:test.
- Respeite HTTP/CLI -> Service -> Store e domínio sem I/O.
- Não implemente. Registre dependências e decisões humanas pendentes.
- Respeite a revisão humana entre as fases.

Exemplo: `/planejar 3` lê `specs/003-persistencia-operacoes-sqlite/spec.md` e escreve `specs/003-persistencia-operacoes-sqlite/plan.md`.

## Artefatos complementares do planejamento

- Criar research.md com fontes consultadas, alternativas, decisoes, motivos e pendencias; distinguir pesquisa nova de consolidacao historica.
- Criar data-model.md com entidades, campos, validacoes, relacionamentos e estados confirmados.
- Criar contracts/README.md com contratos de entrada/saida e erros; acrescentar schemas formais somente quando aplicaveis e confirmados.
- Criar quickstart.md com pre-requisitos e roteiro de execucao/validacao. Distinguir comandos disponiveis de roteiro futuro.
- Criar example.ts somente quando um exemplo TypeScript ajudar a demonstrar o contrato. Validar APIs locais; se faltar implementacao, usar apenas entradas ilustrativas claramente identificadas.
- Linkar os complementos no plan.md. Evitar duplicar detalhes divergentes: spec define requisitos, plano coordena o desenho e complementos detalham cada assunto.
