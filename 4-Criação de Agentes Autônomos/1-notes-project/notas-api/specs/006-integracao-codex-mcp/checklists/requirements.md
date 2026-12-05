# Checklist — Integração Codex/MCP OpsPilot

Referências: [spec](../spec.md), [constituição](../../constitution.md), [servidor existente](../../005-mcp-server-opspilot/spec.md).

- [x] Problema e benefício distinguidos da implementação do servidor MCP existente.
- [x] User stories e requisitos numerados definidos.
- [x] Critérios EARS rastreáveis e verificáveis definidos.
- [x] Configuração local ao projeto, Windows, diretório e banco explicitados.
- [x] Preservação de configurações e ausência de leitura de .env exigidas.
- [x] stdout reservado ao protocolo e descoberta das três tools contemplados.
- [x] Validação isolada e diferença entre configuração instalada e cliente conectado registradas.
- [x] Documentação oficial consultada na conversa e referenciada.
- [x] Próximo número livre verificado e ausência atual da configuração local conferida.
- [x] Escopo separado de cadastro de notification e criação de incidentes pessoais.
- [ ] Revisão humana da especificação.
- [ ] Planejamento e documentos complementares.
- [x] Plano, pesquisa, modelo, contratos e guia preparados após /speckit.plan.
- [x] Parser TOML disponível confirmado; nenhuma nova dependência de aplicação prevista.
- [x] Limitação do cliente no PATH registrada sem concluir ausência de extensão/app.
- [x] Validação do arquivo real e isolamento do banco previstos, reutilizando testes stdio existentes.
- [x] Seis tarefas ordenadas com dependências e critérios de conclusão preparadas após /speckit.task.
- [x] Confirmação no cliente separada da entrega da configuração e do teste com SDK.
- [x] Tarefas e implementação autorizadas nas respectivas fases.
- [x] Configuração instalada e validada com parser real e processo isolado.
- [x] Tools observadas disponíveis na sessão e consulta somente de leitura executada.
- [x] Regressão atual: 117 testes passaram e typecheck passou.
- [ ] Carga do novo arquivo local confirmada após recarga do cliente Codex.
- [ ] Revisão humana final da entrega.

Configuração instalada; evidências em [tarefas](../tasks.md). A sessão já tinha tools disponíveis antes da instalação, portanto a disponibilidade atual não comprova a leitura do novo arquivo. A tarefa 6 e a revisão humana final permanecem pendentes. Nenhuma configuração global, .env ou incidente pessoal foi alterado.
