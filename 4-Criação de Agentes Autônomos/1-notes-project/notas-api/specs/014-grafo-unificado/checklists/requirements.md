# Checklist — Grafo unificado de produção

Status: implementação validada em Node 22.20.0; revisões humanas pendentes. Ver [evidências](../validation.md).

Referências: [especificação](../spec.md), [plano condicional](../plan.md), [tarefas condicionais](../tasks.md), [constituição](../../constitution.md).

## Verificações documentais realizadas

- [x] Memória, constituição e comando local de especificação lidos.
- [x] Próximo número livre 014 identificado na coleção de features.
- [x] Entrada HTTP, estratégias existentes, trace, contexto e composição consultados.
- [x] Contexto/problema, histórias, requisitos numerados, critérios em EARS, escopo e questões em aberto registrados.
- [x] Restrições explícitas production-graph.ts e withStructuredOutput preservadas sem escolher implementação.
- [x] Roteamento automático, tabela no prompt, override por turno e validação de strategy descritos.
- [x] Evento route e campo node em todos os eventos, inclusive summarize, descritos.
- [x] Compatibilidade, segurança, métricas, limites e testes determinísticos previstos.
- [x] Documentação oficial de roteamento estruturado consultada via Context7 e referenciada.
- [x] Na fase de especificação, plano e tarefas foram criados somente como marcadores futuros; histórico preservado.

## Pendências reais

- [x] Q-1: usuário identificou react, planExecute e reflect no pedido de implementação.
- [x] Q-2: compatibilidade local concretizada na implementação autorizada: sem LLM; override válido indisponível retorna 422. Não equivale a aprovação humana.
- [x] Domínio de rotas e tabela implementados a partir dos três identificadores fornecidos.
- [x] Artefatos sincronizados com comportamento implementado e limitações reais registradas.
- [ ] Revisão humana da especificação.
- [x] Planejamento condicional e documentos complementares preparados por solicitação /speckit.plain; fechamento ainda depende de Q-1/Q-2 e V-1.
- [ ] Revisão humana do planejamento.
- [x] Definição de 21 tarefas comuns/documentais condicionais por solicitação /speckit.task; os passos específicos das três estratégias ainda dependem de Q-1 e de T014-03.
- [ ] Revisão humana das tarefas.
- [x] Implementação, 292 testes e typecheck da aplicação em Node 22.20.0.
- [ ] Revisão humana final.

Q-1 foi respondida no pedido de implementação; Q-2 foi resolvida como decisão de compatibilidade e V-1 foi verificado. A implementação expressamente autorizada está validada; revisões humanas permanecem pendentes. Os registros documentais abaixo preservam o histórico das fases anteriores.

## Planejamento preparado em 2026-11-01

- [x] Comando local de planejamento e constituição consultados; feature 014 preservada.
- [x] [Plano](../plan.md), [pesquisa](../research.md), [dados](../data-model.md), [contratos](../contracts/README.md) e [guia](../quickstart.md) produzidos.
- [x] Responsabilidades de serviço/grafo/Store e extração única do contexto definidas.
- [x] Sessão de execução e medição compartilhadas, sem reiniciar limites por nó.
- [x] Estratégias desconhecidas mantidas como Q-1, sem inventar enums/algoritmos.
- [x] Proposta Q-2 para local/422 registrada sem marcar confirmação humana.
- [x] Pesquisa nova via Context7 distingue APIs documentadas de compatibilidade executável não comprovada.
- [x] Proposta de withStructuredOutput real, zero retries e justificativas públicas restritas ao catálogo registrada.
- [x] Propagação de node, sumarização pós-commit, causalidade e delta único do trace detalhados.
- [x] Matriz de testes ligada a CA-1 a CA-12, incluindo transporte fake, cancelamento e concorrência.
- [x] Guia distingue comandos existentes de roteiro futuro; nenhum example.ts com APIs inexistentes.
- [x] Oito documentos relidos após gravação, conteúdo conferido e 34 destinos de links locais verificados sem ausências.
- [x] V-1: versões fixadas, tipos e opções reais conferidos; withStructuredOutput/transporte/usage/abort/retry zero exercitados offline.
- [x] Nós/arestas e testes específicos de react, planExecute e reflect concluídos.
- [ ] Revisão humana do plano condicional e de suas propostas.

Produção documental não confirma execução de testes, suporte do provedor, aprovação da especificação ou autorização de implementação.

## Tarefas preparadas em 2026-11-01

- [x] Comando local de tarefas, especificação, plano, constituição e documentos complementares consultados.
- [x] [Tarefas](../tasks.md) numeradas com dependências e critério verificável de pronto, sem marcar execução.
- [x] Q-1/Q-2 registrados como bloqueios documentais e S-1 como decomposição específica ainda ausente, sem inventar estratégias.
- [x] Instalação/prova V-1 incluída como tarefa futura T014-04, sem execução nesta fase.
- [x] Matriz de cobertura ligada a CA-1 a CA-12; implementação de lógica acompanhada de testes no mesmo commit.
- [x] Atualização/validação dos documentos e exemplos existentes prevista em T014-20; example.ts novo somente após APIs existirem, se útil.
- [x] Regressão, typecheck e evidências reais previstos em T014-21, sem herdar resultados de features anteriores.
- [x] Especificação, plano e guia sincronizados para apontar a lista condicional.
- [x] Cinco documentos relidos; 21 IDs únicos, 52 dependências numéricas anteriores aos dependentes, cobertura dos 12 critérios e 31 destinos de links locais verificados sem ausências.
- [x] S-1 substituído por T014-S01, T014-S02 e T014-S03, implementadas e validadas.
- [ ] Revisão humana da lista de tarefas.

O comando /speckit.task autoriza documentação de tarefas; não confirma as estratégias, aprova artefatos anteriores ou executa implementação.

## Implementação autorizada em 2026-11-01

- [x] Caminho do usuário [production-GraniteSpeechProcessor.ts](../../../src/graph/production-GraniteSpeechProcessor.ts) adotado; START/END, addConditionalEdges e ligação contexto → roteador corrigidos.
- [x] Três estratégias com passos reais, ferramentas compartilhadas e conclusão única.
- [x] strategy opcional validado; override sem inferência e sem preferência persistida.
- [x] type route, node obrigatório em todo evento e summarize pós-commit preservados.
- [x] Schema do modelo aceita reason opcional; trace público usa motivo seguro.
- [x] Uma execução/medidor por turno, limites preservados, abort e isolamento concorrente validados.
- [x] Adaptador real withStructuredOutput com fetch fake e corpo final medido, sem retry/fallback.
- [x] 292 testes em Node 22.20.0, typecheck da aplicação e tipos dos exemplos afetados passaram.
- [x] [Exemplo 014](../example.ts) e exemplos 008/013 executados offline; documentação e evidências atualizadas.
- [x] Rascunho preexistente da feature 002 preservado; falha da checagem global de exemplos registrada nas evidências.
- [x] Dez documentos finais relidos e 57 destinos de links locais verificados sem ausências.
- [ ] Revisão humana do código e dos artefatos finais.

## Complemento da referência visual

- [x] RF-24/CA-13: metrics.route/routeReason publicados com os mesmos valores do evento route.
- [x] Automático e override cobertos nos testes de grafo e HTTP, sem inferência adicional.
- [x] CLI aceita apenas pares válidos e não exibe motivo privado/incompatível.
- [x] T014-22 concluída; typecheck e 294 testes passaram em Node 22.20.0.
- [x] Contratos, guia, modelo de dados e evidências atualizados; revisões humanas preservadas.

Marcação técnica de conclusão não representa revisão humana, chamada real de modelo ou comprovação de qualidade semântica do provedor.
