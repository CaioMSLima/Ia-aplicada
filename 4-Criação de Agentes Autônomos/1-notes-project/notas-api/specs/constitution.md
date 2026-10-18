# Constitution - Notas API

Princípios não negociáveis que toda spec, plano, tarefa e código seguem.

1. Camadas explícitas. Dependências fluem HTTP/CLI -> Service -> Store. Domínio não faz I/O.
2. Validação na fronteira. Toda entrada externa é validada com Zod antes de virar domínio.
3. Erros são de domínio. Falhas previsíveis viram classes de erro, traduzidas em status/saída na borda.
4. Teste é parte da tarefa. Nenhuma lógica nova entra sem teste. Typecheck e testes sempre verdes.
5. Segurança por padrão. Sem segredos no repo. Ações destrutivas passam por guardrails (deny list + pre-commit), não pela confiança no modelo.
6. Spec antes de código. Mudanças relevantes passam por spec -> plan -> task -> implement, com revisão humana entre as fases.
7. Pequeno e reversível. Cada tarefa cabe em um commit.

## Stack obrigatória

Node.js 22, TypeScript ESM strict, Zod, node:test via tsx, node:http.
