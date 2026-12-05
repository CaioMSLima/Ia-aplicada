# Modelo de dados — Status externo

Referências: [spec](./spec.md), [plano](./plan.md), [contrato](./contracts/README.md).

## Entrada pública

| Campo | Tipo | Regra |
| --- | --- | --- |
| provider | Enum github/cloudflare | Opcional, default github; descrição explica as opções e o padrão. |

Objeto estrito. Sem argumento equivale a {}. Não aceitar URL arbitrária. Campos extras, null, tipo errado e enum desconhecido resultam em observação textual de entrada inválida, sem HTTP.

## Resposta externa selecionada

| Campo | Tipo | Regra |
| --- | --- | --- |
| status | Objeto | Obrigatório. |
| status.indicator | String | Obrigatória, não vazia após trim. |
| status.description | String | Obrigatória, não vazia após trim. |

Aceitar/desconsiderar campos extras como page. Não fixar enum de indicator nesta feature: preservar valor textual publicado e validado. Validar dados externos com Zod antes de formatar.

## Estado transitório de execução

Tentativa de 1 a 3, sinal novo com prazo de 6000 ms e classificação de resultado: sucesso, timeout, rede, HTTP ou resposta inválida. Esse estado é interno, não persistido nem retornado como JSON completo.

## Resultado público

Promise<string>, uma linha de sucesso ou erro. Não adicionar tabelas, alterar incidentes ou converter status agregado em severidade local. O [contrato](./contracts/README.md) define as mensagens e o tratamento de erro como observação.
