# Checklist de requisitos — status de provedores externos

Referências: [especificação](../spec.md), [constituição](../../constitution.md).

## Revisão documental realizada

- [x] Problema e benefício definidos sem atribuir causalidade ao status agregado.
- [x] User stories contemplam operador, consumidor da tool e testes isolados.
- [x] Requisitos numerados e critérios EARS rastreáveis.
- [x] Endpoints públicos oficiais verificados e erros de digitação corrigidos.
- [x] Enum, default e descrição do parâmetro provider registrados.
- [x] Timeout, repetição, validação Zod e resultados compactos especificados.
- [x] Falhas finais descritas como observações textuais, sem exceções externas.
- [x] Testes com fetch injetável e sem rede real exigidos.
- [x] Escopo, exclusões e preservação das operações existentes explicitados.
- [x] Decisões propostas distinguem-se de confirmações do usuário.
- [x] Timeout de 6 segundos por tentativa confirmado pelo usuário em 2026-10-24.
- [x] Máximo de 3 tentativas no total (inicial e até duas repetições) confirmado pelo usuário em 2026-10-24.
- [x] Política do plano adotada na implementação: timeout/rede/5xx repetíveis; outros HTTP e resposta inválida não repetíveis.
- [ ] Revisão humana da especificação registrada.

## Próximas fases

- [x] Plano, pesquisa, modelo, contratos e guia preparados após /speckit.plan.
- [x] Tarefas numeradas, com dependências e critérios de pronto, preparadas após /speckit.task.
- [x] Integração assíncrona da CLI e preservação das tools locais analisadas no plano.
- [x] Estratégia de testes com fake fetch e timeout controlado documentada, sem execução nesta fase.

- [ ] Planejamento solicitado e revisado, com documentos complementares da feature.
- [ ] Tarefas definidas e revisadas.
- [ ] Implementação e validação executadas.

## Evidências de implementação — 2026-10-24

- [x] Schemas, serviço, tool, composição e CLI assíncrona implementados após autorização.
- [x] 110 testes passaram sem consulta real aos provedores; dados locais preservados.
- [x] npm run typecheck passou no Node.js 24.16.0.
- [x] Exemplo 004 executado e checado isoladamente com fetch simulado.
- [ ] Checagem conjunta dos exemplos: bloqueada pelo conteúdo de referência incompleto no exemplo 002, preservado nesta feature.
- [ ] Revisão humana final registrada.

Consultas às fontes documentais não foram usadas como testes de rede. A tool permanece disponível em registro/CLI, sem seleção automática por frase no chat.
