# Checklist — Agente com LLM e ferramentas

Referências: [spec](../spec.md), [plano](../plan.md), [tarefas](../tasks.md), [constituição](../../constitution.md).

- [x] Escopo inferido da conversa: conectar LLM ao histórico e às ferramentas existentes.
- [x] Próximo número local 008 conferido sem confundir com numeração do curso.
- [x] Histórias, requisitos numerados e aceite rastreável definidos.
- [x] Configuração OpenRouter por ambiente, sem leitura de .env.
- [x] Modo local preservado e ativação llm explícita.
- [x] Histórico recente, composição e ausência de memória entre conversas delimitados.
- [x] Sete ferramentas existentes enumeradas sem duplicar regras de negócio.
- [x] Validação de chamadas, autorização atual de mutação e não repetição histórica exigidas.
- [x] Limites, cancelamento, erros sanitizados e efeitos já confirmados explicitados.
- [x] Compatibilidade HTTP, mode llm, trace e métricas definidos.
- [x] Gravação atômica da feature 007 preservada.
- [x] Testes com modelo fake e :memory: separados de smoke real.
- [x] Memória semântica, reflexão e Plan-and-Execute fora de escopo.
- [x] SDK, compatibilidade e mecanismos do executor registrados como decisões de planejamento.
- [ ] Revisão humana da especificação e premissas.
- [x] Plano, pesquisa, modelo de dados, contratos e guia preparados após /speckit.plan.
- [x] REST com fetch nativo escolhido sem novas dependências.
- [x] Conversão de sete ferramentas Zod e defaults de entrada validada no exemplo offline.
- [x] Exemplo executável passou em Node 24.16.0, sem rede ou credenciais.
- [x] Política de mutação, cancelamento, trace e códigos de erro detalhados.
- [x] Doze critérios de aceite rastreados à validação planejada.
- [x] Implementação validada com Node 22.20.0 portátil, sem alterar o Node instalado.
- [x] Regressão final: 154/154 testes aprovados em Node 22.20.0; typecheck e exemplo offline aprovados.
- [ ] Revisão humana do planejamento.
- [x] Doze tarefas definidas após /speckit.task, com dependências, entregáveis e critérios de conclusão.
- [x] Testes de transporte, política de mutação, cancelamento tardio, HTTP e histórico distribuídos nas tarefas.
- [x] Doze critérios de aceite rastreados às tarefas.
- [x] Validação Node 22 e smoke real diferenciados da evidência offline existente.
- [ ] Revisão humana das tarefas.
- [x] T001–T012 implementadas após /speckit.implement e validadas com cliente/fetch fake.
- [x] Cancelamento, mutação única, isolamento, trace, erros upstream e configuração cobertos.
- [x] Diagnósticos dos testes anteriores compatibilizados com aviso experimental SQLite do Node 22.
- [ ] Validação real configurada separadamente, se autorizada.
- [ ] Revisão humana final.

Verificações documentais não representam revisão humana, implementação ou execução de testes. A fase documental de tarefas foi seguida da implementação autorizada por /speckit.implement. Evidências e ajustes estão em [tarefas](../tasks.md); smoke real e revisões humanas permanecem pendentes.
