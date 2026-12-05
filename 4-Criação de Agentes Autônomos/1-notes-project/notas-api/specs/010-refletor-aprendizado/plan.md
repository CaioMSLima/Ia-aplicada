# Plano — Refletor de aprendizado

Data: 2026-10-29.
Status: aprovado pelo usuário em 2026-10-29; tarefas preparadas e aguardando revisão humana; implementação pendente.

Referências: [spec](./spec.md), [pesquisa](./research.md), [modelo](./data-model.md), [contratos](./contracts/README.md), [guia](./quickstart.md), [tarefas](./tasks.md), [checklist](./checklists/requirements.md), [constituição](../constitution.md).

## 1. Decisões

- Manter Node 22, TypeScript ESM, `fetch`, Zod e o cliente OpenRouter atual; nenhuma dependência nova.
- Ampliar `ModelClient` com uma operação separada de saída estruturada. `OpenRouterClient` enviará `response_format.type = "json_schema"`, `strict: true`, `additionalProperties: false` e `provider.require_parameters: true`.
- Mesmo com strict, validar localmente o envelope HTTP, o JSON textual e o schema discriminado de `LearningResult`; incompatibilidade do modelo/provedor vira falha sanitizada do job, nunca gravação parcial.
- O refletor recebe somente a última mensagem original. Não recebe histórico, resposta, memórias, ferramentas ou userId no prompt.
- Aprendizado automático existe por padrão apenas no modo LLM. Modo local não chama provedor; testes podem injetar refletor fake.
- Executar reflexão após `append` bem-sucedido, em fila supervisionada, sem bloquear a resposta HTTP.
- Não criar endpoint `/memories`. O comportamento público continua sendo o `/chat` natural.
- Manter no máximo 10 memórias por usuário; ao tentar inserir a 11ª, consolidar fatos relacionados sem usar mensagens do histórico.

## 2. Componentes

| Componente | Responsabilidade |
| --- | --- |
| `src/domain/learning.ts` | Schema estrito, elegibilidade, barreira de segredos e erros sanitizados |
| `src/llm/model-client.ts` | Contrato opcional de conclusão estruturada, separado de tools |
| `src/llm/openrouter-client.ts` | `response_format` JSON Schema e validação do envelope OpenRouter |
| `src/service/learning-reflector.ts` | Prompt fixo, extração e validação dupla do fato |
| `src/service/learning-supervisor.ts` | Fila limitada, concorrência, timeout, drain, close e gerações por usuário |
| `src/service/conversation-chat.ts` | Agenda somente após resposta e mensagens persistidas |
| `src/chat-application.ts` | Composição, habilitação, ownership e fechamento ordenado |
| `src/agents/llm-tool-registry.ts` | Tool interna `forget_preference` vinculada ao userId do turno |
| `src/service/llm-chat-strategy.ts` | Autoriza esquecimento explícito e coordena invalidação antes da exclusão |

## 3. Extração e segurança

O prompt exige exatamente `{ hasLearning, fact }`, um fato durável explícito ou `false/null`. A mensagem é delimitada como dado não confiável. O schema usa união discriminada, chaves estritas e as validações textuais existentes.

Antes da chamada externa e novamente antes de `remember`, bloquear mensagens/fatos com indicadores de segredo: bearer/JWT, chaves privadas, API keys/tokens/passwords nomeados, cookies/sessões, códigos OTP e URLs com credenciais. A barreira é conservadora: achou segredo, descarta o turno inteiro. Não registrar texto ou padrão correspondente.

Regras determinísticas excluem pedido de esquecimento, citação/exemplo/hipótese e comandos operacionais sem declaração durável. O LLM refina a classificação, mas nunca substitui essas barreiras.

## 4. Fila e ciclo de vida

- Concorrência: 1 job; capacidade total: 32; timeout por job: 30 s; sem retry.
- Saturação descarta o novo job com contador/código sanitizado, sem afetar `/chat`.
- Cada job guarda cópias imutáveis de `userId`, mensagem e geração do usuário.
- `runChat` agenda depois do `append`; não aguarda extração, embedding ou SQLite.
- `drain()` existe para testes. `close()` rejeita novos jobs, aborta/aguarda até 5 s e impede escrita tardia antes de fechar Stores próprias.
- Cada usuário possui geração monotônica. Esquecimento incrementa a geração antes de remover; jobs antigos conferem a geração imediatamente antes de `remember`, dentro da exclusão coordenada do supervisor.
- Consistência é eventual: a resposta pode chegar antes da memória estar disponível no turno seguinte.

## 5. Esquecimento

`forget_preference` recebe apenas `{ memoryId: UUID }`; o `userId` vem do contexto validado do turno. A estratégia só permite a tool quando a mensagem atual contém intenção explícita de esquecer e o alvo corresponde unicamente a uma memória recuperada do próprio usuário. Alvo ausente ou ambíguo exige esclarecimento.

O turno de esquecimento não agenda reflexão. Antes do `forget`, o supervisor invalida jobs antigos do usuário. A operação continua contando como a única mutação permitida do turno, assim como abrir/resolver incidente.

## 5.1 Consolidação em até 10 memórias

Depois de extrair um fato novo e antes da escrita final, consultar as memórias atuais do usuário. Com menos de 10, usar `remember` normalmente. Com 10, selecionar somente candidatos semanticamente relacionados e pedir ao modelo uma saída estruturada `{ canMerge, sourceIds, summary }`.

O resumo deve ser curto, autossuficiente e preservar todas as afirmações compatíveis. Contradição, assuntos distintos, alvo ambíguo, segredo ou ausência de pelo menos dois candidatos retorna `canMerge=false`. A Store executará uma operação atômica específica: validar que os IDs ainda pertencem ao usuário, inserir/deduplicar o resumo e remover apenas as fontes confirmadas. Nenhum `await` ocorre dentro da transação SQLite.

Se não houver consolidação segura, o novo fato não é gravado e as 10 memórias existentes permanecem. O job termina como `capacity_preserved`; nunca apagar arbitrariamente a mais antiga. Consolidação usa a mesma fila, geração por usuário, timeout e fechamento do supervisor.

## 6. Contratos e configuração

Adicionar configuração interna `learning.enabled`, derivada do modo LLM e substituível por injeção; não acrescentar variável obrigatória. Fakes podem habilitar a feature no modo local. O contrato HTTP de `/chat` não ganha campos obrigatórios nem afirma que o aprendizado terminou.

Diagnósticos internos registram apenas estado (`completed`, `skipped`, `invalid`, `timeout`, `saturated`, `failed`) e contagens. Nunca mensagem, fato, userId, conteúdo do provedor ou embedding.

## 7. Testes planejados

- Schema válido/inválido, JSON malformado, tool call inesperada e provedor sem suporte.
- Preferência explícita versus pedido pontual, citação, hipótese, terceiro e negação.
- Segredos sintéticos bloqueados antes/depois do modelo, sem texto em logs.
- Resposta não espera refletor; `drain` torna a memória observável.
- Saturação, timeout, falha, shutdown e resposta tardia sem escrita.
- Dedup existente e nenhum retry.
- Esquecimento próprio, alheio, ambíguo, repetido e corrida com extração/embedding pendente.
- Limite de 10, consolidação válida, ausência de candidatos, contradição, falha e isolamento entre usuários.
- Regressão de histórico, métricas, mutações e ferramentas existentes.
- `npm run typecheck` e `npm test` em Node 22, sem rede ou credenciais.

## 8. Fases

1. Revisão humana deste plano. **Concluída em 2026-10-29.**
2. Decomposição e revisão das tarefas. **Decomposição concluída; revisão pendente.**
3. Implementação incremental com fakes.
4. Testes/typecheck Node 22 e atualização documental.
5. Revisão humana final.

Nenhum código de aplicação é autorizado até a revisão humana das tarefas.
