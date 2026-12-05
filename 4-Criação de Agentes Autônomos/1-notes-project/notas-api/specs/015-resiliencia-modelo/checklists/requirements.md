# Checklist — Resiliência de modelo

Referências: [spec](../spec.md), [plano para revisão](../plan.md), [tarefas para revisão](../tasks.md), [constituição](../../constitution.md).

## Verificações documentais

- [x] Memória do projeto, comando de especificação e constituição consultados.
- [x] Próximo número livre 015 identificado, sem alterar features anteriores.
- [x] Clientes de roteamento/geração, composição, contadores e tradução HTTP atuais inspecionados.
- [x] Context7 consultado e assinaturas dos Runnables instalados conferidas; middleware e API de Runnable distinguidos.
- [x] Contexto, histórias, 24 requisitos funcionais e 11 critérios EARS definidos.
- [x] OPENROUTER_MODEL_FALLBACK e metrics.modelUsed normalizados; .env não foi lido ou criado.
- [x] Restrição da fábrica model.ts e ordem retry primário → reserva preservadas.
- [x] Reserva opcional, transição observável, identificação do modelo e 503 descritos.
- [x] Tentativas físicas, uso desconhecido, cancelamento e erros específicos separados do esgotamento 503.
- [x] Nenhum replay de ferramentas/grafo ou nova autorização de mutação permitido.
- [x] Escopo, premissas, lacunas para planejamento e regressões determinísticas registrados.
- [x] Na especificação, plano e tarefas foram criados como marcadores, sem implementação antecipada.
- [x] Verificação da fase de especificação: quatro documentos, 24 requisitos, 11 critérios EARS e nove destinos locais sem ausências.

## Verificações do planejamento — 2026-11-01

- [x] Memória, comando de planejamento, constituição e requisitos da feature consultados; escopo condicional P-1 preservado.
- [x] Context7 consultado novamente; fonte exata da temporização/erros conferida nos tipos e código do core 1.3.2 instalado.
- [x] Até duas primárias, espera cancelável de 500 ms sem jitter e uma reserva propostas explicitamente.
- [x] Limitação do RunnableRetry padrão registrada; extensão tipada condicionada a caracterização executável inicial, sem código nesta fase.
- [x] Arquitetura, arquivos afetados, configuração Zod, identidade, matriz de falhas e precedência de erros documentadas.
- [x] Evento fallback fechado, correlação por inferência e diagnóstico sanitizado em erro definidos no desenho.
- [x] Contagem física/usage desconhecido, isolamento, preservação de ferramentas e políticas auxiliares separados.
- [x] research.md, data-model.md, contracts/README.md e quickstart.md preparados e ligados ao plano.
- [x] Matriz futura de testes node:test/Node 22 relacionada aos onze critérios, sem alegar execução.
- [x] Ao encerrar o planejamento, tarefas permaneciam marcador; nenhuma revisão humana foi marcada automaticamente.
- [x] Oito documentos Markdown conferidos; 71 links locais resolvidos sem destinos ausentes.

## Verificações da decomposição em tarefas — 2026-11-01

- [x] Comando local de tarefas, memória, constituição, spec, plano e quatro complementos consultados.
- [x] Marcador substituído por 24 tarefas numeradas, todas não concluídas, com entrega, dependências e critério verificável de pronto.
- [x] Q-1/P-1 e revisões humanas preservadas como pendências; autorização para implementar não inferida do comando de tarefas.
- [x] Prova tipada de retry e evidência de códigos/identidade destacadas como gates V-1/V-2 antes dos dependentes.
- [x] Testes da lógica nova incluídos nas tarefas técnicas, além de integração para orçamento, cancelamento, ausência de replay e concorrência.
- [x] Rastreabilidade dos 24 requisitos e onze critérios registrada; documentação e evidências de Node 22 incluídas como trabalho futuro.
- [x] Conferência final: 24 IDs únicos, todos abertos, campos de entrega/dependências/pronto presentes e referências de dependência anteriores à tarefa, sem ciclos; oito documentos e 114 links locais sem destinos ausentes.

## Implementação autorizada — 2026-11-01

- [x] /speckit.implement registrado como autorização para executar sob P-1; revisões humanas não inferidas.
- [x] V-1 comprovada com extensão pública de RunnableRetry, espera cancelável de 500 ms e composição withFallbacks real.
- [x] V-2 consolidada com Context7/documentação oficial e fixtures: status numéricos/model/usage; 400/404 desconhecidos terminais, sem código específico inventado.
- [x] Configuração da reserva validada com Zod antes de abrir recursos; local sem campos LLM e modelUsed null.
- [x] Fábrica por inferência integrada às seis origens, com duas primárias/uma reserva e sem replay de contexto/ferramentas.
- [x] Admissão física, uso conhecido/desconhecido, ID efetivo/configurado e ordem causal de fallback verificados.
- [x] Diagnóstico sanitizado sobrevive a falha da reserva; HTTP 503/502/422/504 e CLI verificados sem resposta fictícia ou append em falha.
- [x] Concorrência e mutação fake sem replay, com efeito preservado em falha final; resumo/aprendizado sem herdar política.
- [x] Typecheck e 349/349 testes passaram em Node 22.20.0, sem provedor externo ou credencial real.
- [x] README, spec, plano e quatro complementos sincronizados; [evidências](../validation.md) criadas. Nenhum example.ts novo ou alteração no rascunho preexistente da 002.
- [x] T015-02 a T015-24 concluídas após validação; T015-01 permanece pendência humana. Sem branch, commit, deploy ou aprovação automática.

## Pendências reais

- [ ] Q-1: confirmar alcance de resiliência; pergunta apresentada, premissa de roteador + três estratégias usada enquanto não respondida.
- [ ] Revisão humana da especificação e das premissas P-1 a P-4.
- [ ] Revisão humana do plano e complementos, incluindo quantidade/espera, adaptação de Runnable, classificação e diagnóstico aditivo.
- [ ] Revisão humana das 24 tarefas.
- [ ] Revisão humana final da implementação e das evidências.

Histórico: especificação, planejamento e tarefas alteraram somente documentos, sem testes de aplicação. A implementação posterior autorizada alterou código/transportes, acrescentou testes e produziu evidências próprias da 015; resultados da 014 não foram usados como substituto. Q-1/revisões humanas seguem pendentes, e as caixas históricas registram o que foi conferido em cada fase.
