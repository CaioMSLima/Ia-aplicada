# Quickstart 017 — GET /status

Status: implementado por autorização /speckit implement. Revisão humana formal pendente; [evidências](./validation.md). Referências: [plano](./plan.md), [contratos](./contracts/README.md), [dados](./data-model.md), [tarefas](./tasks.md).

## Pré-requisitos

Usar a raiz que contém package.json, Node 22 com node:sqlite/DatabaseSync e dependências já instaladas. A feature não adiciona pacote ou leitura de .env. Dados novos de requests e uso ficam no mesmo banco OPSPILOT_DB; o DDL original permanece intacto.

Para um smoke isolado no PowerShell, preservar as variáveis do terminal e usar um arquivo novo temporário:

```powershell
$previousStatusDb = $env:OPSPILOT_DB
$previousStatusMode = $env:CHAT_MODE
$previousStatusSummary = $env:SUMMARIZATION_ENABLED
$statusSmokeDb = Join-Path ([System.IO.Path]::GetTempPath()) ("notas-status-" + [guid]::NewGuid().ToString("N") + ".db")
try {
  $env:OPSPILOT_DB = $statusSmokeDb
  $env:CHAT_MODE = "local"
  $env:SUMMARIZATION_ENABLED = "0"
  npm run dev -- --port 3000
}
finally {
  $env:OPSPILOT_DB = $previousStatusDb
  $env:CHAT_MODE = $previousStatusMode
  $env:SUMMARIZATION_ENABLED = $previousStatusSummary
}
```

Em outro terminal, enquanto o servidor estiver ativo:

```powershell
curl.exe -i "http://127.0.0.1:3000/status?since=24"
curl.exe -i "http://127.0.0.1:3000/status?since=0"
curl.exe -i "http://127.0.0.1:3000/status?since=24&since=24"
curl.exe -i -X POST "http://127.0.0.1:3000/status"
```

Esperado: 200 com janela vazia, 400 nas duas queries inválidas e 405 com Allow: GET. since omitido equivale a 24, intervalo permitido 1..720 horas, janela inclusiva por finishedAt. Encerrar cooperativamente o servidor antes de remover manualmente o arquivo temporário. Esse exemplo manual não é a evidência automatizada: os testes usam servidores em porta efêmera, memória/SQLite isolados e fakes.

## Resposta

summary contém total, succeeded, error e cancelled; tokens.prompt/completion/total; cost em USD decimal; latency.samples/p50/p95 em ms. byRoute agrupa a estratégia e byModel agrupa o modelo final do atendimento, incluindo grupo null. Cada request entra uma vez por dimensão.

Cada componente tem knownSum, total nullable e unknownRequests. Total null preserva incompletude, sem apagar a soma conhecida. Tentativas :free custam zero; não há inferência de gratuidade de todo o request pelo modelo final. Legado preserva somente subtotais de entrada conhecidos, com cobertura conservadora.

GET não executa chat/LLM/ferramentas/embedding e não produz request/trace. GET /requests/:id mantém o envelope v1. A contabilidade inclui roteamento, retries/fallback e resumo somente do proprietário; aprendizado em background fica fora.

## Validação reproduzível

```powershell
npm run typecheck
npm test
```

Em ambiente com muitos processos concorrentes, usar a mesma suíte com a opção antes do glob:

```powershell
node --import tsx --test --test-concurrency=2 'src/**/*.test.ts'
```

Não remover testes, alterar assertions ou ampliar timeouts para obter aprovação. Resultados reais e eventuais tentativas com timeout devem ficar nas evidências.

Testes da feature: domínio/query/agregação, ledger, serviço, Store e HTTP, além de integração de resumo. Exercitam janela, precisão/percentis, metadados parciais, fallback misto, :free, captura em erro, shared/owner cancelado, requests concorrentes, rollback/reabertura/idempotência e privacidade. As provas de separação dos subtotais legados e de índice SQLite estão nos testes de integração/Store.

Benchmark offline, com datasets fixos 100/1.000/10.000, sem abrir OPSPILOT_DB:

```powershell
node --import tsx scripts/request-status-bench.ts
```

A saída JSON informa Node/SQLite, implementação, quantidade, tempo de escrita/consulta e variação de heap. Variação de heap pode ser negativa por GC; não é pico de memória. A agregação é exata e síncrona, com custo dependente do volume, sem truncamento.

Não foi criado example.ts: o benchmark e testes exercitam APIs locais reais; os três exemplos JSON dos contratos continuam identificados como documentais.

## Histórico

O roteiro foi criado como proposta no planejamento e vinculado às 31 tarefas na decomposição. Após /speckit implement foi atualizado para os comandos e comportamento disponíveis, preservando a distinção entre exemplos manuais, testes automatizados e revisões formais.
