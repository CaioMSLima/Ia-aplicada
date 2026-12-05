# Instruções do projeto

No início de cada conversa neste projeto, leia e siga a [memória do projeto](.github/codex-instrucritions.md).

## Stack

- Node.js 22, TypeScript ESM com `strict` habilitado.
- Zod para validar entradas externas HTTP e CLI.
- Testes com `node:test`, executados via `tsx`.
- Utilizar `node:http` nativo, sem Express ou Fastify.

## Comandos

Executar em `1-notas-api/`, conforme seu `package.json`:
- `npm run dev`: `tsx src/index.ts`.
- `npm run cli`: `tsx src/cli.ts`.
- `npm test`: `node --import tsx --test "src/**/*.test.ts"`.
- `npm run typecheck`: `tsc --noEmit`.

## Estrutura

- `src/domain`: tipos, schemas Zod e regras puras, sem I/O.
- `src/store`: persistência em memória por trás de interfaces.
- `src/service`: regras de negócio.
- `src/http`: camada HTTP.
- `src/cli.ts`: interface de linha de comando.
- `specs/`: especificações, planos e tarefas.

## Convenções

- Respeitar o fluxo HTTP/CLI → Service → Store.
- Validar entradas externas com Zod.
- Representar erros de domínio com classes e traduzi-los nas bordas.
- Toda lógica nova deve possuir testes; manter `typecheck` e testes passando.
- Nunca commitar segredos nem ler arquivos `.env`.

## Fluxo de trabalho

- Especificar → Planejar → Definir tarefas → Implementar.
- Exigir revisão humana entre as fases; armazenar os artefatos em `specs/`.
- Organizar cada feature em `specs/<NNN>-<slug>/`, com `spec.md`, `plan.md`, `tasks.md` e `checklists/requirements.md`. Manter a constituição global em `specs/constitution.md`, preservar progresso ao atualizar documentos e não marcar revisão humana automaticamente.

- No planejamento, complementar cada feature com research.md, data-model.md, contracts/README.md e quickstart.md, usando links relativos. Incluir example.ts quando util e validar exemplos executaveis. Registrar lacunas explicitamente e preservar o historico de decisoes.
