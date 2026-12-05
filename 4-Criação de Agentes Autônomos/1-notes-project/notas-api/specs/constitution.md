# Constitution - Notas API

Princípios não negociáveis que toda spec, plano, tarefa e código seguem.

1. Camadas explícitas. Dependências fluem HTTP/CLI -> Service -> Store. Domínio não faz I/O.
2. Validação na fronteira. Toda entrada externa é validada com Zod antes de virar domínio.
3. Erros são de domínio. Falhas previsíveis viram classes de erro, traduzidas em status/saída na borda.
4. Teste é parte da tarefa. Nenhuma lógica nova entra sem teste. Typecheck e testes sempre verdes.
5. Segurança por padrão. Sem segredos no repo. Ações destrutivas passam por guardrails (deny list + pre-commit), não pela confiança no modelo.
6. Spec antes de código. Mudanças relevantes passam por spec -> plan -> task -> implement, com revisão humana entre as fases.
7. Pequeno e reversível. Cada tarefa cabe em um commit.
8. Persistência local com SQLite. Novas funcionalidades de persistência usam SQLite embarcado via `node:sqlite` (`DatabaseSync`), por trás das interfaces de Store. Não exigem servidor de banco de dados. Consultas usam prepared statements e parâmetros vinculados, sem concatenação de SQL. O esquema aplica CHECK a todos os campos de domínio fechado e sua criação é idempotente.
9. Dados reproduzíveis. Seeds são idempotentes e preservam alterações já salvas. Testes de persistência SQLite usam `:memory:` com isolamento por teste. Stores mock em memória continuam disponíveis para testes e benchmarks reproduzíveis. Arquivos de dados locais ficam fora do controle de versão.

## Stack obrigatória

## Organização dos artefatos

Cada feature usa `specs/<NNN>-<slug>/` com `spec.md`, `plan.md`, `tasks.md` e `checklists/requirements.md`. A constituição permanece global em `specs/constitution.md`. Os comandos locais identificam features pelo número ou caminho, preservam o progresso e usam links relativos. Checklists registram verificações e pendências reais; sua criação não implica aprovação humana.

## Stack obrigatória

Node.js 22 com suporte a `node:sqlite`/`DatabaseSync`, TypeScript ESM strict, Zod, node:test via tsx, node:http e SQLite embarcado.

## Configuração de persistência de operações

O armazenamento de operações usa `OPSPILOT_DB`, com caminho padrão `./data/opspilot.db`. A composição injeta a implementação SQLite pela interface de Store; o domínio permanece sem I/O.

## Aplicação e compatibilidade

Atualização de 2026-10-21: SQLite é a escolha para novas persistências. A persistência JSON da feature 002 é um comportamento existente; sua migração exige escopo explícito em especificação revisada. Esta atualização não altera por si só os contratos das tarefas nem autoriza avançar da especificação para o planejamento sem revisão humana.

## Documentacao complementar das features

O planejamento produz research.md (fontes e decisoes), data-model.md (dados e validacoes), contracts/README.md (interfaces e erros) e quickstart.md (execucao e validacao) na pasta da feature. example.ts e opcional quando ajuda a demonstrar o uso. Documentos devem apontar pendencias reais e distinguir propostas, exemplos documentais e comportamento implementado. Preservar links relativos, revisoes humanas e progresso existente.
