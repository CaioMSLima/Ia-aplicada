# Modelo de dados 020 — Modo equipe

Referências: [spec](./spec.md), [plano](./plan.md), [contratos](./contracts/README.md). Estruturas conciliadas com a implementação local; revisões humanas formais seguem pendentes. O registro final distingue a evolução frente às propostas.

## Decisão do supervisor

Zod strictObject com exatamente next e brief. next é enum analista, planejador, executor, done. brief é string trim não vazia, até 4.000 caracteres; para os três destinos especialistas, restringir a 1.000. Conservar schema estrutural simples no provedor e validar restrição condicional localmente. Rejeitar propriedades extras, destino fora do enum e tool_calls inesperadas.

next done usa brief como resposta final e não produz Handoff. Para outros destinos, brief é instrução privada de trabalho; sua projeção pública é tratada separadamente.

## Blackboard por request

| Campo proposto | Tipo / validação | Origem |
| --- | --- | --- |
| objective | String não vazia, limitada pelo contrato vigente de message | Pedido original validado; não reescrito pelos papéis |
| evidence | Até 24 entradas | Somente observações reais de tools de leitura |
| plan | Texto de até 2.000 caracteres; nulo antes de existir | Planejador |
| results | Até 20 observações de execução | Dispatcher, não declaração livre do modelo |
| pending | Até 16 lacunas factuais textuais, até 2.000 caracteres cada | Papéis; não autorizações |
| contributions | Até 8 resumos de visitas, até 2.000 caracteres cada | Papel e ordem identificados |

Cada evidência/resultado referencia callId único no request, papel, nome de tool permitido e status success/rejected/error. Valor provém de ToolObservation validada, não de texto inventado. O conjunto serializado do blackboard tem teto proposto de 24 KiB UTF-8; limites de contagem/tamanho se aplicam em conjunto. O contador de oito contribuições é limite técnico de tamanho, e não resolve a unidade de Q-1. Visitas adicionais permitidas por decisão futura exigem revisar esse limite.

Não copiar objetos operacionais inteiros indefinidamente: projetar somente campos necessários e válidos do resultado conhecido. Se evidência necessária não couber, CONTEXT_BUILD_ERROR; não truncar identificadores ou fingir evidência completa. O orçamento de contexto ainda pode ser menor que o teto de armazenamento do quadro.

Cada contribuição indica role e ordem da visita. Evidências e results mantêm referências de proveniência; um plano pode referenciar essas entradas, sem alterar seus fatos. Apenas o coordenador atribui ordem/callId e efetiva updates aceitos.

## Estado interno TeamState

Contém blackboard, next/brief validados, papel ativo, transcript do papel ativo, tool calls pendentes e answer/answerModel finais. Contador de despachos, seenCallIds e consumedMutation pertencem à execução inteira e não podem ser substituídos por saída do modelo.

Defaults produzem objetos novos; updates são snapshots imutáveis validados. Limpar tool calls pendentes após execução e não reaproveitar transcript com pares tool_call/tool de outro papel. Dados do quadro entram nos prompts como dados derivados, não como instrução de sistema.

Sem persistência nem retomada de TeamState entre requests. ChatExecution, autorização, signal, observador e adaptadores são dependências injetadas do request, não JSON produzido pelo modelo.

## Handoff público

Contrato inline: type handoff; node supervisor; from supervisor; to enum de especialistas; brief é uma frase pública fixa por papel, sem copiar a instrução privada do supervisor. Não transportar o quadro, argumentos de mutação, tokens de aprovação ou prompts.

No persistido, seq/occurredAt/redacted/redactionReason seguem metadados atuais; payload contém from, to e brief. brief pode ser null quando ocultado. Em metadata_only, ocultar brief; em sanitized_trace, validar padrões de segredo e tamanho antes de guardar. O inline usa somente frases aprovadas; o persistido aplica projectTrace e mantém os metadados de ocultação. Nenhum caminho recebe o brief privado. Não transformar conteúdo não seguro em motivo público sem sanitização.

## Snapshot v3 e compatibilidade

Adicionar schemaVersion 3 e novos enums de rota/nós/tipo somente na família v3. Manter schemas e DDL v1/v2 congelados e independentes dos novos schemas de domínio; versionar também o código de geração dos CHECKs históricos, ou preservar o SQL canônico anterior como constante verificável.

| Família | Tabelas | Política |
| --- | --- | --- |
| v1 | requests, trace_events, request_usage | Preservar dados, DDL e semântica histórica |
| v2 | requests_v2, trace_events_v2, request_usage_v2 | Preservar suporte a respostas 202 e histórico |
| v3 | requests_v3, trace_events_v3, request_usage_v3 | Snapshots da rota team; handoff e nós novos; 200/202 e erros existentes |

Schema de leitura é união discriminada por versão, sem permitir handoff/rota team em snapshot antigo. v3 amplia rota e nós de inferência; action permite analista/executor, observation continua nó ferramentas, handoff somente supervisor, fallback admite nós de equipe e answer continua resposta/local. Planejador e supervisor não produzem action de ferramenta.

Dados externos passam por Zod. Tabelas STRICT, CHECK dos domínios fechados, chaves estrangeiras e parâmetros vinculados. Criação idempotente em transação. Salvar snapshot, trace e usage atomicamente; detectá-los por requestId único entre versões. GET e /status leem todas as famílias. Valores históricos desconhecidos continuam desconhecidos, sem backfill.


## Implementação autorizada e decisões — 2026-11-08

/speckit.implements autorizou o trabalho técnico e forneceu exemplo do supervisor e prompt factual do analista. O usuário confirmou explicitamente oito handoffs na pergunta de implementação. Q-1 está resolvida; RF-14/CA-11 foram atualizados. O exemplo reforçou o analista sem soluções/propostas e o contrato next/brief com done. Usamos analista como identificador canônico; analizador no esboço é tratado como grafia inconsistente. As APIs executáveis são withStructuredOutput, invoke e describe.

A primeira versão mantém team exclusivamente explícito (strategy team via HTTP ou --strategy team na CLI), preservando o roteamento automático anterior. Essa é a delimitação de implementação enquanto não houver pedido de ampliar a seleção automática; não se atribui ao usuário uma resposta que ele não deu. O planejador permanece sem tools e o executor mantém autorização/aprovação existentes.

Diferenças concretas frente às propostas: término done em vez de finish; Handoff somente para despacho a especialista, sem evento terminal; brief público fixo por papel, separado do brief privado; plano/conclusões com até 2.000 caracteres; pendências derivadas de falhas/rejeições ou ausência de observações, sem hipóteses inventadas pelo analista. Blackboard contém objective/evidence/plan/results/pending/contributions e é efêmero.

A extração de ContextBuildError para domínio puro evita ciclo de módulos, mantendo reexport compatível. StructuredDecisionModel compartilha o transporte instrumentado entre roteador e supervisor. DDL v1/v2 foi congelado antes de ampliar schemas; somente requests team usam v3, preservando os envelopes e produtores anteriores. Nenhuma dependência foi atualizada.

O comando de implementação não foi marcado como revisão humana formal. Consultar [validação](./validation.md) para resultados reais; não houve commit, push ou deploy.
