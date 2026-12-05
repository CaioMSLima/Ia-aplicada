# Tarefas — Refletor de aprendizado

Data: 2026-10-29.
Status: preparadas após aprovação humana do plano; revisão humana e implementação pendentes.

Referências: [spec](./spec.md), [plano](./plan.md), [pesquisa](./research.md), [modelo](./data-model.md), [contratos](./contracts/README.md), [checklist](./checklists/requirements.md).

## Fase 1 — Domínio e contrato estruturado

- [ ] **T001 — Criar o domínio de aprendizado.**
  - Adicionar `src/domain/learning.ts` com união estrita `LearningResult`, schemas Zod, estados/códigos sanitizados e validação do fato.
  - Implementar barreiras puras para segredos, pedido de esquecimento e inelegibilidade determinística.
  - Não registrar nem retornar o texto rejeitado.

- [ ] **T002 — Testar domínio e barreiras.**
  - Cobrir preferência explícita, pedido pontual, citação, hipótese, terceiro, negação e múltiplos candidatos.
  - Cobrir fixtures sintéticas de bearer/JWT, API key, senha, chave privada, cookie, sessão, OTP e URL com credencial.
  - Provar schema estrito, `false/null`, `true/fact`, campos extras e combinações contraditórias.

- [ ] **T003 — Ampliar `ModelClient` para saída estruturada.**
  - Criar operação separada, sem tools, com schema JSON explícito e sinal de cancelamento.
  - Preservar `complete` e todos os consumidores atuais.

- [ ] **T004 — Implementar saída estruturada no OpenRouter.**
  - Enviar `response_format` JSON Schema, `strict: true`, `stream: false` e `provider.require_parameters: true`.
  - Validar envelope, ausência de tool calls, conteúdo JSON e schema local.
  - Falhar fechado em HTTP inválido, modelo incompatível, JSON/schema inválido ou cancelamento.

- [ ] **T005 — Testar o cliente estruturado sem rede.**
  - Inspecionar request completo com `fetch` fake.
  - Cobrir sucesso, incompatibilidade, respostas extras/malformadas, erro HTTP e abort.
  - Garantir que o caminho de tools existente não mudou.

## Fase 2 — Refletor e supervisor

- [ ] **T006 — Implementar `LearningReflector`.**
  - Prompt fixo recebe somente a mensagem original delimitada como dado.
  - Aplicar barreira antes do provedor, schema após o provedor e barreira novamente sobre o fato.
  - Nunca expor ferramentas, histórico, resposta, memórias ou userId ao modelo.

- [ ] **T007 — Testar o refletor com cliente fake.**
  - Provar exatamente a entrada enviada e no máximo uma extração.
  - Cobrir skip anterior ao modelo, saída segura, segredo inventado pelo modelo e falhas sanitizadas.

- [ ] **T008 — Implementar `LearningSupervisor`.**
  - Fila com capacidade 32, concorrência 1, timeout 30 s, sem retry.
  - Implementar `schedule`, `invalidate`, `drain` e `close` com ownership/cancelamento explícitos.
  - Coordenar geração por usuário e verificar validade imediatamente antes de `remember`.
  - Logs aceitam somente códigos/contagens.

- [ ] **T009 — Testar concorrência e ciclo de vida.**
  - Usar promessas controladas, sem sleeps.
  - Cobrir resposta independente, ordem da fila, saturação, timeout, falha, drain e close idempotente.
  - Provar ausência de rejeição não tratada e de escrita após fechamento.
  - Provar dedup existente e nenhum retry.

- [ ] **T009A — Implementar limite e consolidação de memórias.**
  - Limitar a 10 fatos por usuário, contando memórias persistidas, não mensagens.
  - Criar schema/refletor estruturado de consolidação e seleção de fontes relacionadas.
  - Adicionar operação atômica da Store para inserir/deduplicar resumo e remover somente IDs próprios confirmados.
  - Sem merge seguro, preservar as 10 existentes e descartar a nova candidata.

- [ ] **T009B — Testar limite e consolidação.**
  - Até 10 fatos sem consolidação; 11º relacionado reduz novamente para no máximo 10.
  - Cobrir fatos distintos, contraditórios, segredo, schema inválido, falha antes/depois do embedding e concorrência.
  - Provar atomicidade, IDs alheios preservados, isolamento entre usuários e ausência de exclusão arbitrária.

## Fase 3 — Integração do chat

- [ ] **T010 — Integrar agendamento ao `ConversationChat`.**
  - Agendar somente após estratégia válida e `append` bem-sucedido.
  - Não agendar em validação, recall, estratégia, cancelamento ou persistência falhos.
  - Não agendar mensagens de esquecimento.
  - Não aguardar o job na resposta.

- [ ] **T011 — Integrar composição e fechamento.**
  - `createChatApplication` constrói/injeta refletor e supervisor conforme modo/configuração.
  - Modo LLM habilita por padrão; modo local fica desabilitado, salvo fake explícito.
  - Fechar supervisor antes de MemoryStore/ConversationStore; preservar ownership e falha de startup.

- [ ] **T012 — Testar integração natural ponta a ponta.**
  - Com SQLite `:memory:` e fakes: mensagem natural retorna antes do aprendizado; após `drain`, nova conversa recupera o fato.
  - Cobrir histórico, métricas, userId correto, duas pessoas isoladas e modo local sem chamada externa.
  - Garantir ausência de endpoint `/memories` e manutenção do contrato `/chat`.

## Fase 4 — Esquecimento seguro

- [ ] **T013 — Adicionar `forget_preference` ao registro LLM.**
  - Entrada estrita `{ memoryId: UUID }`; nunca aceitar userId do modelo.
  - Resolver alvo apenas entre memórias próprias recuperadas e exigir alvo único.
  - Retornar observação sanitizada `{ removed }`.

- [ ] **T014 — Autorizar e executar esquecimento.**
  - Exigir intenção explícita na mensagem atual original.
  - Contar como única mutação do turno e preservar políticas de incidente.
  - Invalidar geração do usuário antes do `forget`.
  - Pedir esclarecimento em alvo ausente/ambíguo, sem exclusão aproximada.

- [ ] **T015 — Testar esquecimento e corrida.**
  - Próprio, alheio, ID inventado, ambíguo, repetido e falha da Store.
  - Job parado na extração e job parado no embedding não recriam memória após forget.
  - Turno de esquecimento não aprende novamente; declaração posterior pode aprender.
  - Histórico antigo não é apagado nem prometido como apagado.

## Fase 5 — Validação e documentação

- [ ] **T016 — Executar regressão completa.**
  - `npm run typecheck` e `npm test` em Node 22.
  - Testes sem rede pública, credenciais, banco pessoal ou sleeps fixos.
  - Corrigir somente regressões causadas pela feature e registrar falhas preexistentes separadamente.

- [ ] **T017 — Atualizar documentação operacional.**
  - README e quickstart passam a descrever aprendizado natural, consistência eventual, modo local e limites.
  - Remover a afirmação antiga de que o chat nunca aprende automaticamente.
  - Documentar que memória não é autenticação e que forget não apaga histórico/backups.

- [ ] **T018 — Registrar evidências e revisão final.**
  - Criar `validation.md` com comandos, contagens, cenários comprovados e lacunas reais.
  - Atualizar checklist sem marcar revisão humana automaticamente.

## Ordem e gates

T001–T005 precedem T006–T009B; T008–T009B precedem T010–T012; T010–T012 precedem T013–T015. T016–T018 encerram a implementação. Cada fase deve manter typecheck e testes afetados verdes antes da seguinte.

Nenhuma tarefa está autorizada até a revisão humana desta decomposição.
