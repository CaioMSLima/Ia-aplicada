# Guia de validação — MCP OpsPilot

Referências: [spec](./spec.md), [plano](./plan.md), [contratos](./contracts/README.md).

Status: servidor opspilot/1.0.0 implementado com SDK 1.32.2. Handshake, descoberta, chamadas, persistência, stdout e encerramento foram validados automaticamente. Revisão humana final pendente.

## Após implementação

Com dependências instaladas e runtime Node.js compatível com SQLite nativo, um cliente MCP deve iniciar o servidor a partir da raiz do projeto:

```powershell
npm run --silent mcp
```

O processo aguarda mensagens MCP no stdin e não deve imprimir confirmação de início no stdout. Ficar aguardando sozinho no terminal é esperado; é necessário cliente MCP para initialize/listTools/callTool. Não enviar mensagens de chat ou curl para essa entrada: o transporte não é HTTP.

Configurar OPSPILOT_DB e cwd no processo pai/cliente antes de iniciar. Exemplo de configuração de ambiente para teste manual isolado:

```powershell
$env:OPSPILOT_DB = ':memory:'
npm run --silent mcp
```

Esse banco só existe enquanto o processo está ativo. Para persistência, o cliente pode definir um arquivo; default ./data/opspilot.db relativo ao cwd. Não carregar .env nem imprimir valores de configuração como diagnóstico no stdout.

## Validação automatizada prevista

Usar cliente do SDK para conectar, completar handshake e listar exatamente list_alerts/open_incident/resolve_incident. Verificar schemas, chamadas e recuperação após erro. Testar stdio real com captura separada de stderr, sem rede pública ou banco pessoal.

```powershell
npm test
npm run typecheck
```

Validar processo encerrado após fechar o cliente/EOF e persistência em arquivo temporário reaberto pela store existente. Falha de startup deve gerar stderr legível, stdout vazio e saída não zero.

Não foi criado example.ts adicional: os testes com cliente do SDK demonstram o uso completo em [service.test.ts](../../src/mcp/service.test.ts) e [mcp.test.ts](../../src/integration/mcp.test.ts). Eles nunca são importados pelo servidor.

Validação em 2026-10-24, Node v24.16.0 no Windows: 117 testes passaram, incluindo 7 MCP; typecheck e npm exec -- tsc --project specs/tsconfig.json passaram. A pendência histórica dos exemplos registrada na feature 004 não se reproduziu. Node 22 não foi executado nesta validação.
