# Guia de validação — 001-gerenciamento-de-tarefas

Referências: [spec](./spec.md), [plano](./plan.md), [contratos](./contracts/README.md).

Executar na raiz do projeto com dependências instaladas e Node.js 22. Estes comandos documentam a validação; não foram executados nesta atualização documental.

```powershell
npm test
npm run typecheck
npm run dev
```

Com o servidor em execução, validar criação, listagem e conclusão pelas rotas do contrato. O exemplo TypeScript demonstra o service em memória. Para usar a CLI atual, seguir o [guia 002](../002-persistencia-json-cli/quickstart.md).

O [exemplo TypeScript](./example.ts) usa apenas APIs locais do projeto e pode ser executado da raiz com `node --import tsx specs/001-gerenciamento-de-tarefas/example.ts`. Ele não inicia servidor nem grava arquivos.
