# Checklist — Conversa persistente

Referências: [especificação](../spec.md), [plano](../plan.md), [tarefas](../tasks.md), [constituição](../../constitution.md).

## Qualidade documental

- [x] Objetivo, histórias priorizadas e escopo definidos.
- [x] Requisitos numerados e critérios de aceite rastreáveis.
- [x] ConversationStore com create, append e lastMessages contemplado.
- [x] Persistência messages alinhada às convenções SQLite existentes.
- [x] conversationId opcional na entrada e obrigatório no sucesso.
- [x] Janela de 12 mensagens anteriores, ordem, papéis e mensagem atual definidos.
- [x] historyMessages definido sem incluir instruções ou mensagem atual.
- [x] Isolamento, validação, erros e atomicidade do turno contemplados.
- [x] Testes com :memory: e fake especificados; reabertura em arquivo temporário distinguida.
- [x] Ausência atual de prompt/cliente de modelo registrada como lacuna.
- [x] Premissas sobre nomes, UUID, métrica e sequencialidade explícitas.
- [x] Próximo número livre conferido na árvore de specs.
- [x] Plano e tarefas reservados sem antecipar suas fases.

## Revisão e execução

- [ ] Revisão humana da especificação e das premissas.
- [x] Planejamento e documentos complementares preparados após /speckit.plan.
- [x] Store separado, par atômico, ordenação e ciclo de vida definidos.
- [x] Fontes Context7 e limitações da consulta registradas em research.md.
- [x] Contratos e guia distinguem proposta de comportamento implementado.
- [x] Matriz de validação cobre os dez critérios de aceite.
- [x] Solicitação de planejamento registrada sem marcar revisões humanas.
- [x] Fluxo HTTP validado automaticamente com SQLite :memory: e fake.
- [ ] Roteiro manual PowerShell executado pelo usuário.
- [ ] Revisão humana do planejamento.
- [x] Nove tarefas definidas após /speckit.task, com dependências, entregáveis, testes e critérios de conclusão.
- [x] Cobertura dos dez critérios de aceite rastreada às tarefas.
- [x] Propriedade dos recursos, rollback real e reabertura isolada contemplados.
- [ ] Revisão humana das tarefas.
- [x] Implementação entregue após /speckit.implement, com métricas aninhadas conforme referência do usuário.
- [x] 130 testes passaram e typecheck passou em Node 24.16.0.
- [ ] Execução de regressão com Node 22 (não disponível localmente).
- [ ] Revisão humana final.

As marcações documentais registram conferência do conteúdo, sem representar aprovação humana ou validação de código.
