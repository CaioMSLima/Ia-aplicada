# Checklist de requisitos — Servidor MCP de OpsPilot

Referências: [spec](../spec.md), [constituição](../../constitution.md).

## Verificações documentais

- [x] Contexto, benefício e histórias de descoberta/execução definidos.
- [x] Requisitos numerados e critérios EARS rastreáveis.
- [x] Exposição limitada às três tools solicitadas.
- [x] Reutilização de handlers, OpsStore e schemas existentes exigida como fonte única.
- [x] Regra crítica de stdout exclusivo do protocolo e diagnóstico em stderr explícita.
- [x] Ruído do npm considerado: execução silenciosa documentada para clientes stdio.
- [x] Paths service.ts/server.ts conciliados sem duplicar composição.
- [x] Ambiente herdado, OPSPILOT_DB e isolamento de testes documentados, sem .env.
- [x] Teste real de inicialização/listTools por stdio e regressões dos contratos previstos.
- [x] Lifecycle, erros MCP, encerramento e ausência de rede pública contemplados.
- [x] Limites separados de IA/ReAct, clientes externos e transporte HTTP.
- [x] Nome opspilot confirmado pelo usuário no exemplo de /speckit.implement.
- [ ] Revisão humana da especificação registrada.

## Próximas fases

- [x] Oito tarefas ordenadas com dependências e critérios de pronto criadas após /speckit.task.
- [x] Pendência do nome e etapas de validação do SDK preservadas, sem marcar implementação concluída.

- [x] Plano e documentos complementares preparados a pedido de /speckit.plan.
- [x] SDK 1.32.2 proposto após conferir manifesto, Zod e schema completo no código oficial.
- [x] Testes em memória e stdio real, stdout e lifecycle detalhados no planejamento.

- [ ] Planejamento e documentos complementares solicitados e revisados.
- [ ] Tarefas definidas e revisadas.
- [x] Dependência instalada e implementação validada.

Atualização após /speckit.implement: SDK 1.32.2 instalado; 117 testes passaram (7 MCP), typecheck e checagem conjunta dos exemplos passaram em Node v24.16.0. Sem banco pessoal ou rede pública nos testes. Evidências e rastreabilidade em [tarefas](../tasks.md). A revisão humana final continua pendente.
