# Checklist de requisitos — persistência operacional SQLite

Referências: [spec](../spec.md), [plano](../plan.md), [tarefas](../tasks.md).

Verificações executadas em 2026-10-23, após autorização para implementar e prosseguir.

- [x] Quatro tabelas implementadas e criação idempotente.
- [x] Domínios fechados protegidos por CHECK, testados diretamente em SQLite :memory:.
- [x] Seed local com cinco serviços, seis alertas e três runbooks.
- [x] Seed transacional, idempotente e preservando alterações confirmadas.
- [x] Abertura, filtros, resolução e reabertura em arquivo cobertas por testes.
- [x] SQL literal preparado, com parâmetros vinculados e sem concatenação SQL.
- [x] Tools validadas com Zod e descrições em todos os campos de entrada.
- [x] Descrições revisadas pelos seis critérios locais documentados.
- [x] Tools exercitadas com SQLite :memory: e mock.
- [x] Benchmark reproduzível com mock explícito.
- [x] Composição injeta SQLite; CLI usa OPSPILOT_DB e fecha conexão.
- [x] Dados locais e arquivos auxiliares ignorados pelo Git.
- [x] npm test: 85 testes passaram no Node.js 24.16.0, incluindo chat HTTP e quatro testes de respostas detalhadas.
- [x] Respostas de incidentes/alertas/serviços/runbooks e confirmações exibem dados legíveis, sem causas inferidas; JSON original preservado.
- [x] POST /chat executa o exemplo original, retorna answer e persiste incidente sev2 do checkout.
- [x] Comandos incompletos/negados/ambíguos pedem esclarecimento sem mutação.
- [x] Limites HTTP, encerramento da conexão e regressões de /tasks validados.
- [x] npm run typecheck e checagem TypeScript dos exemplos passaram.
- [ ] Validar execução no Node.js 22 (runtime da stack).
- [ ] Comparar as descrições com as seis regras externas, quando fornecidas.
- [ ] Revisão humana final registrada.

A fixture Mercadinho foi definida localmente com autorização do usuário; não é cópia de um mock externo não disponibilizado.
