# Guia de validação — 002-persistencia-json-cli

Referências: [spec](./spec.md), [plano](./plan.md), [contratos](./contracts/README.md).

Executar na raiz do projeto com dependências instaladas e Node.js 22. Estes comandos documentam a validação; não foram executados nesta atualização documental.

```powershell
npm test
npm run typecheck
npm run cli -- create --title "Validar persistência" --data-file ./data/quickstart-tasks.json
npm run cli -- list --filter all --data-file ./data/quickstart-tasks.json
```

Use o ID retornado pela criação nos comandos complete e remove, sempre com o mesmo --data-file. Listar em nova invocação deve recuperar o estado salvo. O arquivo de demonstração permanece no diretório de dados; não é apagado automaticamente.

O [exemplo TypeScript](./example.ts) usa apenas APIs locais do projeto e pode ser executado da raiz com `node --import tsx specs/002-persistencia-json-cli/example.ts`. Ele cria seu próprio diretório temporário e o remove ao terminar.
