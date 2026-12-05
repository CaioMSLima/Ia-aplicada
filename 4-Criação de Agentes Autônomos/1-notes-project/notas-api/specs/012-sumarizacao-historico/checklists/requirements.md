# Checklist — Sumarização do histórico

Referências: [spec](../spec.md), [plano](../plan.md), [tarefas](../tasks.md), [constituição](../../constitution.md).

- [x] Composição, Store e métricas atuais consultadas.
- [x] Nomes normalizados: conversation_summaries, pruning e summarize.
- [x] 28 requisitos e 10 critérios de aceite definidos.
- [x] Janela de 8 mensagens, distinta de 8 turnos e da mensagem atual.
- [x] Lote mínimo de 8 novas elegíveis e reutilização sem recomputação por request.
- [x] Resumo anterior mesclado; decisões, fatos e pendências preservados.
- [x] Meta aproximada de 150 tokens e precisão a definir no plano.
- [x] Cobertura/cursor/revisão persistidos atomicamente e sem apagar messages.
- [x] Lacuna temporária de até 7 elegíveis no contexto explicitada.
- [x] Concorrência, cancelamento, conflito, fallback e cooldown contemplados.
- [x] Resumo separado de histórico/memórias e sem autorização de mutação.
- [x] Métricas, evento summarize e custos separados previstos.
- [x] Testes fake com SQLite :memory: exigidos sem alegar qualidade real.
- [ ] Revisão humana da especificação.
- [x] Plano, pesquisa, modelo de dados, contratos e guia preparados.
- [x] Context7 consultado para saída estruturada e usage do OpenRouter.
- [x] Snapshot/CAS, coalescência, cancelamento e fechamento detalhados.
- [x] Meta/teto estimado, limite de quatro blocos e cooldown explícitos.
- [x] Evento pós-commit e métricas de manutenção separados da estratégia.
- [ ] Revisão humana do planejamento.
- [x] 30 tarefas definidas com dependências e rastreabilidade dos 10 critérios de aceite.
- [ ] Revisão humana das tarefas.
- [x] Implementação, testes com fake e typecheck em Node 22.
- [x] Suíte completa: 235 testes passaram; exemplos offline validados.
- [x] Prompt final do usuário aplicado com teto de 150 estimados/600 caracteres.
- [ ] Revisão humana final.

Evidências técnicas estão em [validation.md](../validation.md). Código e testes implementados após autorização, sem dependência nova; dados de testes isolados. Aprovações humanas permanecem pendentes.
