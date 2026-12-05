# Decisões e fontes

Referências: [spec](./spec.md), [plano](./plan.md), [modelo](./data-model.md).

## Decisões atuais — 2026-10-23

A solicitação de prosseguir autoriza completar modelos ausentes localmente. O [seed](../../src/domain/mercadinho.ts) fixa o cenário de cinco serviços, seis alertas e três runbooks. catalog/inventory, tiers e textos dos runbooks são decisões desta implementação, não dados recuperados de um mock externo.

- SQLite DatabaseSync, sem ORM nem driver externo; chamadas são síncronas.
- SQL literal, placeholders e prepared statements em todas as queries e comandos.
- Seed em transação, DO NOTHING somente para conflito da chave; nunca substituir operações persistidas.
- Tipos/schema compartilhados com mock, e banco :memory: isolado para testes de tools.
- Composição operacional própria e CLI executável; tarefas existentes continuam independentes.
- Resolução idempotente com resumo opcional; ausência de serviço/incidente gera erro; ausência de runbook de serviço existente retorna null.
- Descrições usam seis critérios locais documentados no contrato; texto das regras externas continua desconhecido.

## Fontes consultadas via Context7

[Node.js 22 — SQLite](https://nodejs.org/docs/latest-v22.x/api/sqlite.html): DatabaseSync, parâmetros vinculados, statements e fechamento. [Zod](https://github.com/colinhacks/zod): objetos estritos, enum, default e metadados de descrição. As transações e regras de seed são decisões de desenho do projeto.

Node.js 22.13 dispensa flag experimental; execução validada no ambiente Node.js 24.16.0 disponível. Não foi declarado teste em Node.js 22.
