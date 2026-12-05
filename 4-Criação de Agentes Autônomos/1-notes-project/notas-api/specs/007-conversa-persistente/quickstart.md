# Guia de execução e validação — Conversa persistente

Status: implementação entregue e validada por testes automatizados. Roteiro PowerShell manual disponível, ainda não executado.
Referências: [plano](./plan.md), [contratos](./contracts/README.md), [modelo](./data-model.md), [spec](./spec.md).

## Ambiente e diretório

Executar na raiz que contém [package.json](../../package.json). Nesta cópia não há subpasta 1-notas-api. Utilizar Node.js 22 com suporte a node:sqlite e dependências já declaradas, sem nova biblioteca ou chave de modelo.

O banco segue opsPath programático ou OPSPILOT_DB, com padrão ./data/opspilot.db. Não ler .env. Para demonstração manual, escolher arquivo temporário ou :memory:, evitando dados pessoais.

## Verificação

~~~powershell
npm run typecheck
npm test
~~~

A suíte inclui SQLite :memory: por teste, fake capturando contexto, HTTP por loopback, rollback real no segundo INSERT e reabertura de arquivo em diretório temporário.

Critérios: histórico 0 no primeiro turno e 2 no segundo; com 16 mensagens anteriores enviar só as últimas 12; preservar todo o histórico; mensagens com timestamp igual ordenadas por seq; nenhuma mistura entre conversas; 400/404 antes de chamar fake; erro do fake não grava par; erro no segundo INSERT reverte o primeiro; instrução histórica não reexecuta operação.

## Demonstração HTTP documental

Em PowerShell, usar SQLite em memória:

~~~powershell
$previousOpsDb = $env:OPSPILOT_DB
try {
  $env:OPSPILOT_DB = ":memory:"
  npm run dev
} finally {
  if ($null -eq $previousOpsDb) {
    Remove-Item Env:OPSPILOT_DB -ErrorAction SilentlyContinue
  } else {
    $env:OPSPILOT_DB = $previousOpsDb
  }
}
~~~

Com o servidor rodando, em outro terminal:

~~~powershell
$firstReply = Invoke-RestMethod -Uri "http://127.0.0.1:3000/chat" -Method Post -ContentType "application/json" -Body (@{ message = "liste alertas" } | ConvertTo-Json)
$nextReply = Invoke-RestMethod -Uri "http://127.0.0.1:3000/chat" -Method Post -ContentType "application/json" -Body (@{ message = "liste serviços"; conversationId = $firstReply.conversationId } | ConvertTo-Json)
$firstReply.metrics.historyMessages
$nextReply.metrics.historyMessages
~~~

Resultados esperados: 0 e 2; IDs iguais. Em :memory: reiniciar perde conversas. Persistência entre reinicializações deve ser verificada pelo teste de arquivo temporário, não por este roteiro.

## Fake e recursos

Nos testes, injetar ChatStrategy.run que copia { message, history } e retorna answer/action/data/mode local e metrics opcionais. composeMessages monta o prompt histórico + atual. Há fake que retorna Promise e fake que rejeita, comprovando await na borda HTTP.

Uma Store de conversa injetada permanece sob responsabilidade do teste. Teardown deve fechar servidor, Stores e conexões externas e só depois remover diretórios temporários. Fechar recursos em finally inclusive em falha de assert.

## Evidências desta fase

npm test: 130 testes aprovados, zero falhas/skips. npm run typecheck: exit 0. Runtime observado: Node 24.16.0, único Node disponível no PATH. Execução em Node 22 permanece não verificada.

O sandbox falhou ao iniciar com helper_unknown_error; comandos escalados autorizados funcionaram. O fluxo equivalente ao roteiro HTTP foi validado nos testes automatizados, inclusive retomada, métrica, isolamento e reabertura. Os comandos PowerShell de demonstração não foram executados manualmente; não há example.ts adicional.

A alteração de contrato para metrics.historyMessages segue a referência do usuário em /speckit.implement. Revisões humanas continuam pendentes.
