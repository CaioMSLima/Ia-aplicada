# Contratos 017 — GET /status

Status: contrato implementado por autorização /speckit implement; ver [plano](../plan.md) e [evidências](../validation.md). Revisões formais permanecem pendentes. Referências: [spec](../spec.md), [modelo de dados](../data-model.md), [quickstart](../quickstart.md).

## 1. Entrada HTTP

- Método GET, caminho exato /status.
- Query opcional since, quantidade de horas; omissão equivale a 24.
- Valor textual de dígitos ASCII, convertido somente após validação e limitado a inteiro seguro 1..720. "024" equivale a 24.
- Vazio, sinal, whitespace, fração, expoente, zero, valor >720, parâmetro desconhecido e repetição de since são inválidos, mesmo se as duas ocorrências tiverem valor igual.
- Contar duplicatas e validar as chaves antes de converter URLSearchParams em objeto. A sintaxe é avaliada após a decodificação normal da URL; um "+" literal vira espaço e é rejeitado.
- Não há corpo, filtro adicional ou requestId de entrada. GET não produz requestId novo.
- /status/ não é alias proposto. O roteamento exato evita confusão com status de provedores ou /requests/:id.

Método incompatível tem precedência sobre query inválida, retorna 405 e header Allow: GET. Depois validar query antes de acessar Store.

## 2. Saída 200

Content-Type: application/json; charset=utf-8, conforme o helper HTTP já existente. Propor Cache-Control: no-store para o relatório local, sem ETag/cache intermediário nesta feature.

| Campo | Tipo/semântica |
|---|---|
| schemaVersion | 1, versão do envelope do status |
| generatedAt | ISO UTC do relógio capturado uma vez |
| sinceHours | inteiro normalizado |
| window | from/to ISO UTC, field "finishedAt", inclusive true |
| groupByModel | "final", para explicitar atribuição por request |
| summary | Stats global |
| byRoute | lista de objetos { route: "react" / "planExecute" / "reflect" / null, stats: Stats } |
| byModel | lista de objetos { model: identificador técnico validado ou null, stats: Stats } |

window.to = generatedAt. window.from = generatedAt menos sinceHours × 3.600.000 ms. A inclusão é from <= finishedAt <= to; requisições em execução não participam. A visão do banco é a materializada no único SELECT de leitura da consulta; não há promessa de incluir um commit concorrente posterior.

### Stats

| Campo | Tipo/semântica |
|---|---|
| total | inteiro não negativo: quantidade de requests |
| succeeded | quantidade com outcome succeeded |
| error | quantidade com outcome failed; inclui 4xx e 5xx preparados |
| cancelled | quantidade com outcome cancelled |
| tokens.prompt | TokenAggregate |
| tokens.completion | TokenAggregate |
| tokens.total | TokenAggregate do total reportado, sem inferência pela soma |
| cost | CostAggregate |
| latency | { unit: "ms", samples: inteiro, p50: number ou null, p95: number ou null } |

total = succeeded + error + cancelled e latency.samples = total. Percentis usam durationMs de todos os outcomes. A posição nearest-rank é ceil(p × n), iniciando em 1. Quando n=0, percentis null; caso contrário são números finitos não negativos.

TokenAggregate:
- knownSum: soma inteira segura das parcelas conhecidas.
- total: mesmo valor de knownSum se todos os requests tiverem cobertura completa nesse componente; null se houver lacuna.
- unknownRequests: quantidade de requests incompletos nesse componente, entre zero e Stats.total.

CostAggregate:
- currency: "USD".
- knownSum: string decimal canônica não negativa, por exemplo "0" ou "0.0012".
- total: string igual a knownSum se unknownRequests for zero; caso contrário null.
- unknownRequests: quantidade de requests com custo incompleto.

Cada componente tem cobertura própria. Um request pode ter tokens incompletos e custo conhecido zero por todas as chamadas serem explicitamente gratuitas. "0" em knownSum com total null significa que não há parcela monetária conhecida positiva; não comprova gratuidade.

Não arredondar o custo na API nem somar detalhes upstream. O agregado é contabilidade observada das chamadas associadas a requests, sem taxas de aquisição de créditos ou promessa de conciliação financeira.

### Grupos e atribuição

- Os buckets particionam os requests uma vez por dimensão; chave null mantém registros sem dimensão, inclusive falhas/cancelamentos.
- Ordenar chaves não nulas por comparação ordinal de string; null por último. Não depender de localeCompare ou ordem de SELECT.
- Cada lista reconcilia contagens, knownSum e unknownRequests com o global. Cada bucket calcula seus próprios percentis.
- byModel usa o modelo final já persistido, sem preencher modelo vencedor em falha. Tokens/custo do request podem conter roteamento, resumo e tentativas de outros modelos. Este agrupamento não é relatório de custo por modelo físico.
- Um modelo final :free não faz um request misto virar gratuito. A política de gratuidade opera por tentativa antes da agregação, conforme o plano.

## 3. Exemplos documentais

Os JSON abaixo são exemplos documentais do contrato implementado, não cópias de respostas live. Foram verificados contra os schemas locais; as fixtures de testes exercitam os mesmos invariantes.

### Janela vazia completa

```json
{
  "schemaVersion": 1,
  "generatedAt": "2026-11-04T12:00:00.000Z",
  "sinceHours": 24,
  "window": {
    "from": "2026-11-03T12:00:00.000Z",
    "to": "2026-11-04T12:00:00.000Z",
    "field": "finishedAt",
    "inclusive": true
  },
  "groupByModel": "final",
  "summary": {
    "total": 0,
    "succeeded": 0,
    "error": 0,
    "cancelled": 0,
    "tokens": {
      "prompt": { "knownSum": 0, "total": 0, "unknownRequests": 0 },
      "completion": { "knownSum": 0, "total": 0, "unknownRequests": 0 },
      "total": { "knownSum": 0, "total": 0, "unknownRequests": 0 }
    },
    "cost": { "currency": "USD", "knownSum": "0", "total": "0", "unknownRequests": 0 },
    "latency": { "unit": "ms", "samples": 0, "p50": null, "p95": null }
  },
  "byRoute": [],
  "byModel": []
}
```

### Stats parcial de três requests

Fixture conceitual: um request pago com uso completo (prompt 100, completion 20, total 120, custo 0.0012); um request :free com tokens desconhecidos e custo zero; um request legado com subtotal prompt 50, sem cobertura integral. Durações 10, 20 e 100 ms; dois sucessos e uma falha. O segundo e o terceiro contam como incompletos para tokens; somente o terceiro para custo.

```json
{
  "total": 3,
  "succeeded": 2,
  "error": 1,
  "cancelled": 0,
  "tokens": {
    "prompt": { "knownSum": 150, "total": null, "unknownRequests": 2 },
    "completion": { "knownSum": 20, "total": null, "unknownRequests": 2 },
    "total": { "knownSum": 120, "total": null, "unknownRequests": 2 }
  },
  "cost": { "currency": "USD", "knownSum": "0.0012", "total": null, "unknownRequests": 1 },
  "latency": { "unit": "ms", "samples": 3, "p50": 20, "p95": 100 }
}
```

Este segundo JSON é somente um Stats, não o envelope de resposta completo.

## 4. Erros públicos

Envelope segue o padrão existente: objeto error com code e message sanitizados, sem detalhes de Zod/SQL/stack nem conteúdo da query refletido.

| HTTP | code | Situação |
|---|---|---|
| 400 | INVALID_QUERY | Query inválida ou desconhecida/duplicada |
| 405 | METHOD_NOT_ALLOWED | Método diferente de GET; Allow: GET |
| 500 | REQUEST_STORAGE_ERROR | Store falhou, fechou ou devolveu dado persistido inválido |
| 500 | STATUS_AGGREGATION_ERROR | Contagem/soma segura ou invariantes do status impossíveis; nunca truncar resultado |
| 500 | INTERNAL_ERROR | Erro inesperado sanitizado pelo tradutor atual |

Exemplo documental de 400:

```json
{
  "error": {
    "code": "INVALID_QUERY",
    "message": "Use since como um inteiro de horas entre 1 e 720, sem parâmetros adicionais ou repetidos."
  }
}
```

Propor uma classe StatusAggregationError no domínio e sua tradução na borda. Não adicioná-la ao enum de erros de request de chat: /status não cria um request observado. Sem Store/status configurado no servidor de tarefas isolado, /status permanece fora de suas rotas; a aplicação completa deve injetar o serviço.

## 5. Contratos internos implementados

- RequestStatusService recebe RequestStore e now: () => Date injetável; seu método de consulta recebe sinceHours já validado ou usa o mesmo schema na fronteira de serviço e retorna o envelope validado.
- RequestStore.listStatusRows({ from, to }): readonly StatusSourceRow[]. A janela recebida é validada; o resultado é uma lista materializada de uma visão consistente, sem acesso preguiçoso após fechar transação.
- RequestStore.saveFinal(snapshot, usage?): void preserva a assinatura antiga com segundo argumento opcional; novo fluxo oficial sempre passa RequestUsage. Uso não é incorporado no formato público do snapshot.
- RequestStore.get(requestId) e close() mantêm os contratos atuais. O Store em memória implementa os mesmos filtros/cobertura e faz cópia defensiva.
- Porta de tentativa/escopo: chamada por envio e por request, identificadores efêmeros, fechamento idempotente e freeze na selagem. Incluir opção por chamada em cliente estruturado, summarizer e coordinator, sem estado global no ModelClient.
- Não adicionar API pública para listar requests brutos, pesquisar por usuário ou recuperar ledger de tentativas.

As APIs estão disponíveis nos módulos locais de serviço/Store/domínio. TurnObservation.usage é opcional para compatibilidade com observadores antigos. UsageAccounting expõe trust(), incomplete(), scope(): () => void e attempt(model?): UsageAttempt; a tentativa expõe response(payload), fallback(usage) e close(). RequestUsageLedger.seal() congela o agregado. ModelCallOptions.usage propaga a porta por chamada estruturada; structuredUsage certifica essa capacidade separadamente de instrumented. Clientes/handlers opacos produzem cobertura incompleta; context metrics/trace/GET individual mantêm seus contratos.
