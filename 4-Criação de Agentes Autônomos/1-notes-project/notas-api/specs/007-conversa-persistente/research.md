# Pesquisa e decisões — Conversa persistente

Data: 2026-10-26. Propostas de planejamento, ainda não implementadas.
Referências: [plano](./plan.md), [modelo](./data-model.md), [contratos](./contracts/README.md), [spec](./spec.md).

## Fontes verificadas

- Código local: [composição HTTP](../../src/index.ts), [composição operacional](../../src/ops-application.ts), [chat local](../../src/service/ops-chat.ts), [SQLite operacional](../../src/store/sqlite-ops-stores.ts), [schema](../../src/store/ops-schema.ts), [erros HTTP](../../src/http/errors.ts), [dependências](../../package.json).
- Context7: resolve-library-id para Node.js e Zod, seguido de query-docs. Selecionado /nodejs/node/v22_20_0 pela aderência ao major 22 e fonte oficial; /colinhacks/zod pela fonte oficial e cobertura do Zod 4.
- [API SQLite do Node.js 22.20.0](https://github.com/nodejs/node/blob/v22.20.0/doc/api/sqlite.md): DatabaseSync, banco :memory:, prepare e parâmetros vinculados. A consulta retornou operações básicas; não retornou exemplo específico de rollback.
- [API Zod](https://github.com/colinhacks/zod/blob/main/packages/docs/content/api.mdx): strictObject rejeita propriedades extras; strings têm limites min/max. A consulta não trouxe trecho específico de UUID; confirmar z.uuid().optional() na dependência instalada durante implementação/typecheck.

A estratégia BEGIN IMMEDIATE/COMMIT/ROLLBACK reaproveita o padrão já existente em SqliteOpsStore.seed; é decisão do projeto, não evidência de transação executada nesta fase. Não usar APIs modernas ausentes no major 22.

O arquivo do skill context7-mcp não pôde ser lido: o servidor filesystem restringiu acesso à raiz do projeto, e o terminal não iniciou. As consultas Context7 seguiram diretamente as instruções fornecidas em AGENTS.md. Nenhum comando de teste foi executado.

## Registro de decisões

| Decisão | Motivo | Alternativa |
| --- | --- | --- |
| Store separado no mesmo arquivo | Mantém ConversationStore independente de OpsStore e não altera contrato MCP/CLI | Acrescentar métodos a OpsStore acoplaria domínios |
| Conexão própria por instância | Evita expor conexão privada de SqliteOpsStore; ciclo de vida explícito | Refatorar toda persistência para conexão comum amplia escopo |
| conversations e messages | Diferencia conversa vazia de identificador inexistente | Inferir existência por messages não atende erro 404 |
| append recebe par de turno | Atende atomicidade com interface pequena | Duas chamadas independentes deixam gravação parcial |
| Sequência inteira de inclusão | Ordena corretamente sob timestamps iguais | Ordenar por UUID/timestamp pode inverter turnos |
| Histórico DESC LIMIT e reversão | Busca somente a janela necessária e devolve ordem cronológica | Carregar todo o histórico cresce sem limite |
| Respondedor injetável | Permite fake e contexto explícito sem serviço externo | Acoplar SDK real exigiria credenciais e novo escopo |
| Serviço async, Store sync | Aceita fakes assíncronos; transações curtas com DatabaseSync | Transação envolvendo geração mantém lock desnecessário |
| instructions vazio | Hoje não há prompt de sistema; não inventar instruções operacionais | Criar prompt novo mudaria comportamento sem requisito |
| Métrica no topo do JSON | Corresponde à spec e não exige infraestrutura nova | Instrumentação global não existe hoje |

## Riscos e tratamento

Bancos :memory: separados não compartilham tabelas: testes devem manter a mesma Store de conversa em todos os turnos. O índice inclui conversation_id e seq para limitar consultas. Bloqueios SQLite tornam-se erro de armazenamento sem sucesso falso, sem política de retry nova.

Histórico não fornece autorização adicional nem reexecuta ferramentas. Operação externa já executada pode sobreviver a falha de gravação das mensagens; não prometer rollback distribuído. Ausência de autenticação e simultaneidade por conversa já está fora de escopo.

## Histórico

- 2026-10-26, specify: janela de 12 mensagens anteriores, UUID, historyMessages no topo, isolamento e par atômico propostos.
- 2026-10-26, plan: decisões físicas e contratos detalhados; solicitação /speckit.plan registrada. Revisões humanas continuam pendentes.

## Implementação — 2026-10-26

A execução escalada autorizada funcionou apesar do sandbox indisponível. Skill Context7 lido e consultas refeitas para /colinhacks/zod e /nodejs/node/v22_20_0; z.uuid().optional() compilou e passou nos testes da dependência instalada. Runtime local observado foi Node 24.16.0; não houve validação executável em Node 22. A referência do usuário priorizou estratégia run com message/history e métricas aninhadas; decisões anteriores de respondedor e campo no topo foram substituídas. Resultado: 130 testes e typecheck aprovados.
