# Tarefas 018 — War Room web

Referências: [spec](./spec.md), [plano](./plan.md), [checklist](./checklists/requirements.md), [constituição](../constitution.md).

Pedido /speckit.implement em 2026-11-05 autoriza executar a feature completa conforme a proposta de backend integrado. A decomposição abaixo supre o marcador anterior, sem marcar revisões formais. Produção do plano já concluída permanece registrada.

- [ ] H-1 — Revisão humana formal da spec/plano e decisões D-1 a D-9; execução técnica autorizada pelo pedido acima.
- [x] T018-00 — Produzir planejamento e quatro complementos; realizado no turno de planejamento.
- [x] T018-01 — Domínio e Store transacional de aprovação. Dependências: T018-00. Pronto: decisão/efeito atômicos, repetição, expiração e reabertura testados.
- [x] T018-02 — Gate por execução para modos local/LLM, preservando autorização e legado. Dependências: T018-01. Pronto: 202 antes de efeito, três estratégias e isolamento cobertos.
- [x] T018-03 — Observabilidade aditiva v2 e agregação mista. Dependências: T018-00. Pronto: snapshots v1 preservados e v2 consultáveis sem duplicação.
- [x] T018-04 — Rotas de aprovação e CORS. Dependências: T018-01/02/03. Pronto: HTTP, tokens, preflight e erros testados sem efeitos indevidos.
- [x] T018-05 — Aplicação web, contratos, rede, configuração e estado. Dependências: T018-04. Pronto: typecheck e testes puros de validação/isolações passam.
- [x] T018-06 — UI acessível de chat/trace/aprovação/configurações e temas. Dependências: T018-05. Pronto: build e testes de navegador nos fluxos principais passam.
- [x] T018-07 — Regressão final, documentação e evidências. Dependências: T018-01 a 06. Pronto: backend/frontend typechecks/testes/build, smoke e limites reais documentados.
- [ ] H-2 — Revisão humana final da implementação e das evidências.

Nenhuma tarefa técnica é marcada antes da validação. Revisões formais continuam abertas.

Validação técnica final: 437 testes backend no Node 22.20.0, seis testes frontend, cinco testes de navegador, typechecks e build verdes; ver [evidências](./validation.md). H-1/H-2 continuam abertos. A execução técnica adotou a proposta de backend integrado conforme /speckit.implement, sem converter o comando em revisão formal ou resposta individual retroativa.

- [x] T018-08 — Substituir gravidades públicas por low/medium/high conforme pedido de 2026-11-06, incluindo mediu no chat, compatibilidade SQLite por codec e exemplos. Dependências: T018-01 a T018-07. Pronto validado: 441 testes backend, sete frontend, cinco navegador, typechecks e build; sem perda de dados ou remoção de constraints.

- [x] T018-09 — Corrigir rejeição de pedido natural com ação, gravidade e serviço; reconhecer aliases em português e assunto do incidente, preservar Aprovar/Negar e clientes locais legados. Validado: 452 testes backend e typecheck; modelo simulado nas três estratégias, sem chamada ao provedor real. H-1/H-2 continuam abertos.
