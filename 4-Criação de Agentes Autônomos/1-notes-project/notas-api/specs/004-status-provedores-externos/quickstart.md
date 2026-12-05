# Guia de validação — Status de provedores externos

Referências: [spec](./spec.md), [plano](./plan.md), [tarefas](./tasks.md), [contrato](./contracts/README.md).

Status: tool implementada e disponível no registro/CLI. O comando de consulta real acessa a internet; o exemplo com fake fetch e a suíte automatizada não usam rede.

## Consultar e validar

Na raiz do projeto, com dependências instaladas e runtime Node.js compatível com a stack:

```powershell
npm run ops -- check_provider_status
npm test
npm run typecheck
npm exec -- tsc --project specs/tsconfig.json
```

O primeiro comando fará consulta real a GitHub por padrão e imprimirá uma string JSON de uma linha. Uma indisponibilidade da consulta aparecerá como observação textual, não como rejeição. Não é necessário jq nem chave de API.

Para cloudflare, a entrada programática será {provider: "cloudflare"}; detalhes em [contratos](./contracts/README.md). A CLI aceitará o mesmo objeto JSON como segundo argumento conforme os comandos atuais, observando o tratamento de aspas do shell utilizado.

## Testes sem rede

Injetar fake fetch na composição, devolver Response com status.indicator/status.description e chamar execute aguardando seu resultado. Simular falha de transporte, 5xx e timeout; conferir no máximo três chamadas e sinais de 6000 ms distintos. JSON inválido, HTTP 4xx e entrada inválida devem encerrar sem repetição indevida.

Confirmar que as tools locais, chat, benchmark e dados SQLite :memory: continuam funcionando e sem chamadas de rede incidentais. Falha da API pública não deve impedir o restante do diagnóstico.

O [exemplo executável](./example.ts) demonstra Cloudflare com fetch falso e SQLite :memory:. Execute da raiz com `node --import tsx specs/004-status-provedores-externos/example.ts`. A descrição contém "simulado" e não afirma o estado real do provedor.

## Evidências e pendência documental

Em 2026-10-24, npm test passou com 110 testes e npm run typecheck passou no Node.js 24.16.0. O exemplo 004 executou sem rede e passou a checagem isolada:

```powershell
npm exec -- tsc --ignoreConfig --noEmit --target ES2022 --module NodeNext --strict --skipLibCheck --types node specs/004-status-provedores-externos/example.ts
```

A checagem conjunta `npm exec -- tsc --project specs/tsconfig.json` ainda falha porque o [exemplo 002](../002-persistencia-json-cli/example.ts) contém uma referência textual/código incompleto. Esse arquivo foi preservado; não se declara a validação global de exemplos aprovada. Execução no Node.js 22 ainda não foi verificada.
