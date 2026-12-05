# Checklist 018 — War Room web

Referências: [especificação](../spec.md), [plano pendente](../plan.md), [tarefas pendentes](../tasks.md), [constituição](../../constitution.md).

## Verificações realizadas

- [x] Memória, AGENTS.md, constituição e comando local de especificação lidos.
- [x] Próximo número livre 018 conferido entre as pastas de features.
- [x] Instruções de design principal e automática lidas e referenciadas.
- [x] Rotas de chat/request, contrato de entrada/resposta e traces em tempo de execução/persistidos inspecionados.
- [x] Ausência de 202, rota de decisão e CORS explícito no servidor registrada.
- [x] Restrição atual de snapshots de sucesso a HTTP 200 registrada como lacuna de compatibilidade.
- [x] Cinco histórias de usuário, 18 RF e 14 critérios EARS registrados.
- [x] Chat POST /chat, trace tipado, aprovação, engrenagem/URL, base /opspilot/ e CORS contemplados.
- [x] Estados vazios, temas, escala de espaçamento e acessibilidade incluídos em requisitos verificáveis.
- [x] Resultado desconhecido, decisão duplicada, expiração e troca de API contemplados sem alegar contratos implementados.
- [x] Premissas, limites de escopo e lacunas de planejamento declarados.
- [x] Q-1 apresentada ao usuário antes de fechar o escopo; resposta ainda pendente.
- [x] Plano e tarefas criados apenas como marcadores, sem antecipar as fases seguintes.
- [x] Documentação oficial do Vite consultada via Context7 para base pública e separação da API.

## Pendências

- [ ] Resposta de Q-1: backend completo de aprovação ou frontend dependente de API futura.
- [ ] Atualizar requisitos e aceites conforme a resposta de Q-1 e fechar o rascunho.
- [ ] Revisão humana da especificação e premissas P-1 a P-6.
- [ ] Planejamento e complementos, após autorização.
- [ ] Revisão humana do plano e posterior decomposição de tarefas.
- [ ] Implementação e validação técnica, em fases futuras.

Nenhuma revisão humana foi marcada. Não foram executados testes, build ou typecheck: esta fase altera somente documentação. O terminal falhou na inicialização; a inspeção e a gravação usaram as ferramentas de filesystem. A skill Context7 não pôde ser lida pelo conector por limite de diretório; as instruções explícitas de consulta do projeto foram seguidas diretamente nas ferramentas Context7.

## Planejamento solicitado — 2026-11-05

- [x] /speckit.planing identificado como pedido da última feature indicada, 018, sem ambiguidade.
- [x] Comando local de planejamento, constituição, memória, spec e artefatos existentes lidos; número e slug preservados.
- [x] Skill Context7 lida por terminal escalado; Vite, React e Node 22 consultados via resolve-library-id e query-docs.
- [x] Caminhos reais de escrita local/LLM, grafo, contexto, startup, DDL e Store de requests inspecionados.
- [x] Escopo de backend integrado registrado como proposta D-1; Q-1 não marcado como respondido.
- [x] Plano com arquitetura, módulos previstos, portas, schemas, riscos e matriz CA-1 a CA-14 elaborado.
- [x] research.md, data-model.md, contracts/README.md e quickstart.md criados e ligados ao plano.
- [x] Gate antes da mutação, opt-in required e compatibilidade de clientes legados definidos.
- [x] Decisão/mutação na mesma transação, capability, expiração, repetição e reconciliação planejadas.
- [x] Tabelas aditivas v2, leitura de snapshots v1/v2 e agregação mista planejadas, sem migrar ou apagar dados.
- [x] Base pública/API, geração por troca de instância, trace inline/persistido, CORS e estados acessíveis especificados tecnicamente.
- [x] Roteiro distingue comandos atuais e futuros, sem instalar pacotes, ler arquivos de ambiente ou alegar testes executados.
- [x] Spec atualizada apenas para registrar passagem de fase; 18 RF e 14 CA preservados. Tarefas seguem sem decomposição.
- [ ] Confirmar Q-1 e revisar premissas/decisões D-1 a D-9; revisão humana da spec permanece aberta.
- [ ] Revisar plano e complementos; autorizar decomposição em tarefas.
- [ ] Executar provas G-1/G-2/G-3 na fase de implementação autorizada.
- [ ] Implementar e validar, após as passagens de fase adequadas.

O item histórico “Planejamento e complementos, após autorização” acima foi atendido pela produção documental nesta fase; não representa revisão humana. Não houve implementação, instalação, testes, build ou typecheck neste turno.

## Conferência documental final do planejamento

- [x] Cinco entregáveis do planejamento relidos e comparados ao conteúdo gravado; cinco exemplos JSON documentais parseados, sem erros.
- [x] 37 links locais dos cinco entregáveis conferidos em 19 destinos distintos, todos existentes.
- [x] Contagem da spec reconferida: 18 RF e 14 CA; nenhum caractere de substituição encontrado nos cinco entregáveis ou na spec.
- [x] Revisões humanas e confirmação individual de Q-1 permanecem abertas; somente produção documental foi marcada como realizada.

Esta conferência valida documentos e exemplos JSON, não schemas de aplicação novos nem os testes futuros.


## Implementação autorizada — 2026-11-05

- [x] /speckit.implement registrado como autorização técnica para executar a 018 conforme a proposta integrada, sem marcar revisões humanas.
- [x] Marcador de tarefas decomposto antes da execução, com dependências e critérios; histórico de planejamento preservado.
- [x] Domínio, capability, Store SQL/mock, decisão atômica, expiração e reconciliação implementados.
- [x] Gate por execução integrado às ferramentas existentes e aos modos local/LLM, preservando autorização e clientes legados.
- [x] G-1/G-2/G-3 demonstrados por testes de suspensão, v1/v2, rollback/reabertura e dois processos concorrentes.
- [x] Rotas de aprovação, CORS/preflight, mesma origem e erros implementados e testados.
- [x] Web com base /opspilot/, chat, trace, cartão, configurações, isolamento, temas e semântica acessível implementada.
- [x] Backend typecheck e suíte completa no Node 22.20.0 passaram: 437 testes, zero falhas.
- [x] Frontend typecheck, seis testes puros e build passaram no Node 22.20.0.
- [x] Fluxos de navegador testados com API fake e API local real em memória, incluindo perda da resposta sem repetir POST.
- [x] Capturas claro/escuro e 320 px inspecionadas; reflow, foco e contraste dos controles conferidos.
- [x] README raiz/web, artefatos e relatório de evidências atualizados com comandos e limites reais.
- [ ] Revisão humana final da spec/plano/implementação e decisões; não presumida pela execução.
- [ ] Auditoria com leitor de tela real e zoom 200% do navegador; estes limites estão nas evidências.

Detalhes, resultados e falhas intermediárias corrigidas estão nas [evidências](../validation.md). Nenhum deploy ou commit realizado; alterações anteriores preservadas.

- [x] Conferência final de navegador: cinco testes passaram (23,6 s), incluindo desenvolvimento e preview sob /opspilot/, API real, reconciliação e foco após decisão.
- [x] T018-01 a T018-07 concluídas somente após testes/typechecks/build; H-1 e H-2 permanecem abertos.

- [x] Conferência documental pós-implementação: nove artefatos da feature lidos, exemplos JSON parseados e destinos dos links locais verificados. T018-00 a T018-07 completas; H-1/H-2 abertas; sem caracteres de substituição encontrados.

## Troca de gravidades solicitada — 2026-11-06

- [x] API, ferramentas, prompt, autorização, chat, UI e exemplos atualizados para low/medium/high; mediu aceito como escrita de medium no chat.
- [x] Formato SQLite v1 preservado por codec privado; títulos/histórico não reescritos e nenhuma migração destrutiva executada.
- [x] Regressões para nomes antigos rejeitados, dados legados e aprovações após reabertura adicionadas.
- [x] Typechecks, build, 441 testes backend, sete frontend e cinco de navegador passaram.
- [ ] Revisões humanas formais permanecem abertas.
