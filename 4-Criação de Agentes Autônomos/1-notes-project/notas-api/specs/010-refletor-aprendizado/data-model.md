# Modelo de dados — Refletor de aprendizado

Não há tabela nova. A feature reutiliza `memories` e `memory_metadata` da feature 009.

## Objetos em memória

`LearningResult`:

```ts
type LearningResult =
  | { hasLearning: false; fact: null }
  | { hasLearning: true; fact: string };
```

`LearningJob` contém internamente identificador opaco, `userId`, mensagem original, geração do usuário, estado e `AbortController`. Mensagem/fato nunca aparecem em logs.

`ConsolidationResult` é estrito: `{ canMerge: false, sourceIds: [], summary: null }` ou `{ canMerge: true, sourceIds: UUID[2..10], summary: string }`.

Estados: `queued → extracting → embedding → completed`; terminais alternativos: `skipped`, `invalid`, `timeout`, `cancelled`, `failed`, `saturated`.

## Invariantes

- No máximo um fato por turno.
- `hasLearning=false` implica `fact=null`.
- Escrita somente se a geração do job ainda for a geração corrente do usuário.
- Esquecimento incrementa a geração antes da exclusão.
- Nenhum job escreve após início/fim do fechamento.
- Fatos continuam vinculados por `user_id`; `userId` permanece identidade declarada, não autenticação.
- Cada usuário possui no máximo 10 fatos ativos após um job concluído; falha de consolidação preserva os 10 existentes e descarta somente o novo candidato ainda não persistido.
