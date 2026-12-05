# Validação 017 — GET /status

Data: 2026-11-04. Execução técnica autorizada por /speckit implement após spec, planejamento e tarefas. P-1 a P-6/D-1 a D-10 são premissas operacionais documentadas, sem aprovação humana formal presumida.

Referências: [spec](./spec.md), [plano](./plan.md), [tarefas](./tasks.md), [pesquisa](./research.md), [dados](./data-model.md), [contratos](./contracts/README.md), [quickstart](./quickstart.md), [checklist](./checklists/requirements.md).

## Ambiente e comandos

Windows PowerShell, Node **v22.20.0**, SQLite **3.50.4**, TypeScript ESM strict, Zod e dependências existentes. CPU: 11th Gen Intel Core i7-11800H @ 2.30 GHz. Node 24.16.0 é o padrão do terminal; o executável oficial 22.20.0 foi baixado do nodejs.org para uma pasta temporária após autorização da ferramenta, sem alterar a instalação padrão. PATH foi ajustado somente no processo de validação para os subprocessos usarem Node 22.

O sandbox falhou na inicialização do terminal/node_repl; comandos de execução foram autorizados por escalada e edição/leitura usaram filesystem. Não foram lidos .env, banco real ou credenciais. Nenhum pacote foi instalado/alterado por esta feature; as modificações preexistentes no repositório foram preservadas.

```powershell
$statusRuntimeBin = Join-Path $env:TEMP 'notas-api-node22-017/node-v22.20.0-win-x64'
$statusNode22 = Join-Path $statusRuntimeBin 'node.exe'
$statusNpm = Join-Path $statusRuntimeBin 'node_modules/npm/bin/npm-cli.js'
$env:PATH = $statusRuntimeBin + ';' + $env:PATH
& $statusNode22 $statusNpm run typecheck
& $statusNode22 $statusNpm test -- --test-concurrency=2
& $statusNode22 --import tsx --test --test-concurrency=2 'src/**/*.test.ts'
& $statusNode22 --import tsx scripts/request-status-bench.ts
git -c core.safecrlf=false diff --check -- src scripts/request-status-bench.ts README.md specs/017-status-requests
```

## Resultados

- Typecheck passou no Node 22.20.0, inclusive após o cenário novo de concorrência.
- Primeira suíte completa: **423 testes passaram**, zero falhas/cancelamentos/skips/todo, em **42,26 s**, pelo npm test com a flag acrescentada após o glob.
- Após acrescentar o cenário de requests simultâneos: npm test executou 424 testes; 422 passaram, um falhou por prazo no script de métricas e um foi cancelado por timeout no startup MCP. Ambos são testes preexistentes com subprocessos, sem falha de assert da feature 017. Tentativa preservada; ela não é considerada aprovação final.
- **Resultado final: 424 testes passaram**, zero falhas/cancelamentos/skips/todo, em **107,25 s**, com --test-concurrency=2 antes do glob e Node 22.20.0. São 40 testes novos sobre a base de 384. A suíte inclui o cenário final de requests simultâneos e todas as regressões; nenhum prazo ou verificação foi relaxado.
- Testes focados anteriores de domínio/ledger/Store/HTTP/resumo passaram. A fixture de corrupção foi ajustada para declarar uma tentativa antes de gravar custo malformado, pois o CHECK já impedia custo não zero sem tentativa; nenhuma proteção foi removida.
- Três exemplos JSON dos contratos foram parseados e validados nos schemas statusResponseSchema/statsSchema ou no envelope de erro esperado.
- Whitespace conferido sem erro. Nenhum timeout/assert foi alterado ou teste desativado para obter resultado.

## Evidências por aceite

| Critério | Evidência executável |
|---|---|
| CA-1 | [Domínio](../../src/domain/request-status.test.ts), [serviço](../../src/service/request-status.test.ts) e [HTTP](../../src/http/status-routes.test.ts): ausência/24/024, limites, inválidos/duplicados/desconhecidos, precedência de método e Allow. |
| CA-2 | [Stores](../../src/store/request-status.test.ts): ±1 ms, limites inclusivos, ISO com/sem fração, futuro e paridade; serviço verifica uma leitura e um relógio. |
| CA-3 | Domínio: contagens globais por outcome; HTTP: graph/router, erros semânticos, retry/fallback como um atendimento. |
| CA-4 | Domínio: nearest-rank 10/20/30/40/100, um/zero, grupos com seus próprios percentis. |
| CA-5 | [Ledger](../../src/service/request-usage-ledger.test.ts), domínio e [integração](../../src/service/request-usage-integration.test.ts): campos independentes, legado, subtotal, fonte única, uso válido antes de saída inválida, selagem e overflow. |
| CA-6 | Projeção/ledger/HTTP: :free sem usage, pago→free mantendo parcelas anteriores, custo decimal; integração local com resumo pago e captura em erro estruturado. |
| CA-7 | Domínio/HTTP: null nas falhas, ordenação ordinal, reconciliação de custos/contagens e agrupamento pelo modelo final; concorrência compartilha adapters sem misturar requests. |
| CA-8 | HTTP/domínio: janela vazia completa, zeros distintos de desconhecidos, grupos vazios e percentis null. |
| CA-9 | HTTP/Stores: GET repetido sem novos logs/requests, canário privado ausente, Store falho/fechado/corrompido sanitizado; snapshot individual mantém formato v1. |
| CA-10 | Stores: banco legado/reabertura, DDL base preservado, FK/CHECK, índice de expressão, idempotência conjunta e rollback por trigger na extensão. Integração/HTTP: resumo owner/shared, cancelamento e resultado tardio; suíte completa cobre regressões. |

A prova dos subtotais históricos executou grafo com 3 tokens de roteamento + 7 de resposta e resumo independente de 20 tokens; promptTokens permaneceu 10 e summaryPromptTokens 20. Isso habilita a soma conhecida de entrada do legado sem classificá-la como total integral certificado.

A prova de índice executou EXPLAIN QUERY PLAN sobre julianday(finished_at) e encontrou requests_finished_jd no SQLite embarcado. A guarda de um segundo só seleciona candidatos; o filtro definitivo numérico mantém a janela pública exata.

## Medição offline

[Benchmark](../../scripts/request-status-bench.ts) usa datasets fixos sem conteúdo privado, uma estratégia/modelo, durações variadas e consumo conhecido zero, com memória ou SQLite :memory:. Mesma máquina/processo Node 22; valores de uma execução de desenvolvimento, sem limiar de desempenho aprovado.

| Requests | Store | Escrita (ms) | Consulta/agregação (ms) | Variação de heap (bytes) |
|---|---|---:|---:|---:|
| 100 | memória | 28,61 | 21,27 | 3.723.168 |
| 100 | SQLite | 100,22 | 6,37 | 2.452.600 |
| 1.000 | memória | 91,19 | 40,03 | 4.715.600 |
| 1.000 | SQLite | 1.017,21 | 85,28 | 2.858.296 |
| 10.000 | memória | 506,72 | 190,72 | 19.179.728 |
| 10.000 | SQLite | 11.464,55 | 400,10 | -48.784 |

Todos os datasets retornaram o total exato. Heap pode diminuir por GC; esses números não representam pico. Escrita mede carga de fixture com validação e commit por request, não throughput de modelo. Consulta é síncrona, tem memória O(n) e ordenação O(n log n); 720 horas não limitam cardinalidade. Não há truncamento, amostragem, percentil aproximado ou worker novo.

## Contratos e limites concretos

- Nova extensão física: request_usage(request_id, usage_json), STRICT, PK/FK, CHECKs de campos/limites/invariantes e Zod completo em save/read. Requests/trace_events e snapshot v1/GET individual permanecem com a forma anterior.
- Begin/send/usage por tentativa seguem a porta local. TurnModel usa AttemptObserver; cliente estruturado recebe UsageAccounting por chamada, com capacidade structuredUsage separada. Nenhum estado de request é armazenado no cliente compartilhado.
- A composição oficial nova fornece sidecar em saveFinal; assinaturas antigas sem uso continuam como legado. Regravação divergente não insere contabilidade retroativa.
- Handlers/adapters opacos, campos ausentes e tentativas sem resposta permanecem incompletos. Ausência certificada de envio e variante configurada :free são zeros conhecidos; modelo final gratuito não apaga custo pago/desconhecido anterior.
- Total reportado é independente de prompt+completion. Custo é decimal normalizado do number recebido do JSON; não recupera precisão anterior ao parse nem inclui tabela de preços, detalhes upstream ou taxa de compra.
- Resumo compartilhado pertence somente ao owner. Se esse request selar antes do trabalho terminar, guarda prefixo com cobertura incompleta e ignora callbacks posteriores; não reassocia consumo nem reabre snapshot.
- Background/aprendizado e execuções sem request proprietário ficam fora. Falha de persistência não reexecuta chat/ferramenta nem desfaz efeitos anteriores.
- Revisões humanas formais T017-01 e T017-31 permanecem abertas; passagem técnica foi autorizada pelo comando de implementação. Nenhum commit, publicação ou aprovação final automática.
