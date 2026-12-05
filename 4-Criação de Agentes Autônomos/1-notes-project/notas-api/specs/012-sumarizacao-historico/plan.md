# Plano — Sumarização incremental do histórico

Data: 2026-10-30.
Status: implementado após /speckit.implement; revisões humanas pendentes. Ver [evidências](./validation.md).

Referências: [spec](./spec.md), [pesquisa](./research.md), [dados](./data-model.md), [contratos](./contracts/README.md), [guia](./quickstart.md), [tarefas](./tasks.md), [checklist](./checklists/requirements.md), [constituição](../constitution.md).

## 1. Decisões

- Janela global passa de 12 para **8 mensagens anteriores**, em todos os modos; atual não é parte da janela. Turno confirmado continua sendo o par user/assistant.
- Gatilho: **pelo menos 8 mensagens novas elegíveis** fora da janela e depois de through_seq. Contar linhas por conversa, nunca subtrair números seq globais.
- Sumarizar todas as elegíveis do snapshot, mesclando o texto anterior. Sem chamada no caminho de cache. Mensagens originais não são excluídas.
- Meta de texto: aproximadamente **150 tokens estimados**, teto de **150 estimados / 600 unidades UTF-16**, usando estimateTokens já existente (chars/4). Resumo curto pode ter menos de 150; não encher nem impor tamanho mínimo artificial.
- Reutilizar cliente OpenRouter/fetch e Zod. Não adicionar SDK, biblioteca de agentes ou tokenizer nesta fase.
- Persistência na mesma conexão da ConversationStore, com transação curta para snapshot e gravação condicional. Sem nova conexão isolada que quebre :memory:.
- Janela 8 + atualização em lote 8 mantém a lacuna deliberada de até 7 mensagens antigas aguardando o lote. Não ampliar silenciosamente a janela para 15.

## 2. Componentes propostos

| Arquivo | Responsabilidade |
| --- | --- |
| src/domain/conversation-summary.ts | Schemas, tipos, limites, erros e evento sanitizado |
| src/store/conversation-schema.ts | DDL aditivo de conversation_summaries |
| src/store/conversation-store.ts | Contratos de snapshot/leitura/commit condicional |
| src/store/sqlite-conversation-store.ts | Snapshot consistente e CAS na conexão existente |
| src/service/history-summarizer.ts | Interface e adaptador LLM de extração estruturada |
| src/service/summary-coordinator.ts | Gatilho, cooldown, limite, coalescência, cancelamento e evento |
| src/llm/model-client.ts | Resposta estruturada com usage opcional sem quebrar a API anterior |
| src/llm/openrouter-client.ts | Transporte estruturado com limite de saída e leitura de usage |
| src/service/conversation-chat.ts | Ordem do turno, janela 8 e composição do estado |
| src/service/chat-contracts.ts | Campo conversationSummary separado e fonte summary |
| src/context/tokens.ts | Novo campo estimado summary e total correspondente |
| src/domain/llm.ts | União de trace estendida com summarize |
| src/chat-application.ts | Configuração, injeção e encerramento |
| src/chat-metrics.ts / src/chat-cli.ts | Preservar exibição de métricas e exibir evento sem texto privado |

São caminhos futuros ou extensões propostas. Nenhum arquivo de aplicação foi alterado no planejamento.

## 3. Snapshot e cobertura

A Store confirma existência do UUID e abre uma transação síncrona de leitura para:
1. Ler a linha de resumo atual e as 8 últimas mensagens, depois reordená-las cronologicamente.
2. Definir windowStartSeq como o menor seq da janela; se não houver histórico, elegíveis = [].
3. Ler todas as linhas da mesma conversa com seq > through_seq e seq < windowStartSeq, em ordem ascendente. Sem resumo, usar limite inferior zero.
4. Devolver cópias imutáveis de resumo, mensagens recentes e elegíveis; encerrar transação antes do modelo.

Sequências têm lacunas globais entre conversas. through_seq é um seq real da conversa e eligible.length determina o gatilho. A Store deve evitar carregar sem limite um legado enorme: usar varredura ordenada com limite de tamanho acumulado e retornar explicitamente inputTooLarge, sem fingir que o lote foi completo.

Contrato de snapshot inclui complete: boolean. complete false nunca autoriza commit. A implementação pode contar elegíveis e coletar até o limite operacional; não marcar cobertura de linhas que ficaram de fora.

Nova conversa ainda sem histórico não faz sumarização. Dados antigos já existentes podem passar por primeira atualização; banco pessoal não será usado em testes.

## 4. Sumarizador e orçamento

HistorySummarizer recebe previousSummary e lote de mensagens {seq, role, content}, com sinal. Adaptador usa saída estrita {summary:string}, sem ferramentas. Prompt pede decisões/justificativas, fatos confirmados, pendências; distingue proposta, pedido e ação confirmada. Preserva identificadores essenciais, incertezas e atualizações posteriores, sem inventar execução.

A resposta é validada com Zod: texto trim não vazio, sem NUL, no máximo 600 unidades UTF-16 e sem padrões de segredo reconhecidos. Não cortar resposta longa nem aceitar finish_reason length. Falha preserva estado e ativa cooldown; não enviar pedido corretivo automático.

Antes da chamada externa, reutilizar containsSecret em cada mensagem e no resumo anterior. Mensagem marcada é substituída integralmente por marcador de omissão com o mesmo seq/role; segredo não vai ao sumarizador. Original no banco não muda. Resumo retornado também passa pela barreira. Isso tem as limitações dos padrões atuais; não afirmar detecção universal.

Para texto grande:
- Limite por chamada: **6000 tokens estimados** do JSON completo de mensagens enviado ao sumarizador, incluindo sistema, instruções e resumo anterior.
- Dividir conteúdo em partes identificadas por seq/role/índice, sem cortar pares substitutos Unicode. Uma mensagem longa pode gerar várias partes; elas não viram linhas novas nem novas mensagens recentes.
- Reservar orçamento para o máximo de 600 caracteres do resumo intermediário ao preparar os blocos e validar novamente o payload efetivo antes de cada chamada.
- No máximo **4 chamadas por atualização**; o resultado de cada bloco vira previousSummary do seguinte em memória. Somente confirmar cobertura após TODOS os blocos validados.
- Se o conjunto não couber em quatro blocos, devolver INPUT_TOO_LARGE sem chamada/persistência parcial e aplicar cooldown. Não há garantia de compactar qualquer legado arbitrário nesta feature.
- Tempo máximo compartilhado da atualização: **30 s**, incluindo blocos e commit; o turno continua limitado aos 180 s existentes. Saída do provedor limitada a **512 tokens** incluindo JSON; isso é limite de transporte, não prova de que o resumo tem 150 tokens reais.

Usar mesmo modelo já configurado. Compatibilidade com structured outputs deve ser conferida na implementação/configuração; require_parameters true não converte um modelo incompatível em compatível.

## 5. Transporte e usage

Acrescentar método opcional completeStructuredDetailed, retornando {value:unknown, usage:{promptTokens:number|null}} e aceitando maxOutputTokens opcional validado. O método existente completeStructured mantém retorno unknown e pode delegar ao mesmo transporte, devolvendo apenas value. Não alterar respostas do refletor/consolidador para um envelope inesperado.

Adaptador prefere método detalhado; cliente injetado que só implementa completeStructured continua utilizável com usage desconhecido/null. Se não houver nenhuma capacidade estruturada, falhar com código sanitizado e cooldown, preservando a resposta principal.

OpenRouter: response_format json_schema, strict true, additionalProperties false, stream false e provider.require_parameters true; max_tokens vem do limite validado. Exigir stop, sem tool calls; JSON inválido/length/upstream vira erro de sumarização tratado pelo coordenador. Usage ausente ou inválido é null, não zero. Não logar payload/chave.

Não adicionar campo de custo monetário inventado. Chamadas e prompt tokens do sumarizador são contadores separados; não representam custo total em dinheiro nem medem reflexão assíncrona.

## 6. Atualização condicional

commitSummary recebe snapshot completo, expectedRevision (0 quando ausente), expectedThroughSeq e novo texto. Em BEGIN IMMEDIATE:
- Conferir linha atual e versão esperada; ausência versus presença também participa da comparação.
- Conferir que a cobertura proposta é maior, corresponde ao último seq do conjunto completo e que o intervalo de mensagens dessa conversa ainda corresponde ao snapshot. Não confiar em um through_seq arbitrário de chamada interna.
- Conferir sinal, Store aberta e ainda haver consumidor ativo imediatamente antes da escrita; a operação síncrona não contém await.
- INSERT para primeira revisão ou UPDATE condicional, incrementando revisão e atualizando timestamp UTC.
- COMMIT; em falha, rollback sem mudar texto/cursor.

Em conflito, devolver {committed:false,current} e usar estado atual; não chamar modelo novamente na mesma requisição nem emitir evento de sucesso. Snapshot antigo não pode cobrir novas linhas inseridas durante await. Mensagens são append-only no projeto; alteração externa de intervalo deve ser detectada como conflito/erro, nunca aceita silenciosamente.

A implementação deverá comparar IDs/seq/conteúdo ou fingerprint determinístico do intervalo, calculado dentro da transação; não manter o snapshot como fonte de confiança sem releitura. A checagem deve incluir que o conjunto era anterior à janela capturada.

## 7. Coalescência, cancelamento e fechamento

Um registro de trabalhos compartilhado no processo é identificado por namespace do banco + conversationId. Namespace de arquivo usa caminho absoluto normalizado; :memory: próprio recebe identidade exclusiva; DatabaseSync injetado usa identidade daquele objeto. Não usar conversationId sozinho, misturando bancos.

Uma atualização ativa por chave. Seguidores aguardam o mesmo trabalho sem iniciar outro modelo. Cada consumidor respeita seu sinal/orçamento; desconectar um não cancela os demais. Contador de consumidores ativos e sinal próprio da atualização bloqueiam commit se todos desistirem. Timeout de 30 s cancela trabalho e descarta resoluções tardias.

Após aguardar, reler snapshot atual para montar resumo + janela coerentes; no mesmo turno não iniciar segunda atualização, mesmo se novos turnos tiverem criado mais um lote. Um próximo request reavalia.

Entre processos não há coalescência de chamadas externas: CAS impede sobrescrita, mas dois processos podem pagar pela mesma tentativa. Isso será documentado e testado em duas conexões; não adicionar leases/fila durável/exactly-once nesta feature.

close interrompe novos trabalhos da composição e cancela/drena os que usam sua Store antes de fechá-la. Se uma atualização compartilhada usa recursos da composição encerrada, abortá-la, permitir fallback aos outros consumidores ainda vivos e remover a entrada do registro. Não fechar Store de chamador nem recursos de outra composição. Alterações mínimas no close/startup devem preservar integração HTTP/CLI e learning supervisor, sem revisão ampla desse subsistema.

## 8. Cooldown e falhas

Falha de provedor, JSON inválido, resumo vazio/excessivo, segredo retornado, incapacidade estruturada ou entrada grande: status failed, resumo/cursor anterior intactos e **60 s de cooldown por conversa**, contado por relógio monotônico injetável.

Requests no cooldown não chamam modelo nem escrevem resumo. Após prazo, somente um request elegível tenta novamente; sem timer de retry automático. Registro de cooldown em memória limitado a **256 chaves inativas**, com expiração/LRU; não remover trabalho ativo para liberar espaço. Se todas as vagas estiverem ocupadas por trabalho ativo, usar fallback de capacidade sem iniciar chamada. Reiniciar processo perde cooldown, mas preserva resumo/cursor. Não prometer backoff durável.

Falha ao ler dados/summary corrompido gera ConversationStorageError 500: não compor contexto baseado em cursor inválido. Falha de commit preserva o último resumo lido, gera diagnóstico STORAGE_ERROR e fallback somente se for possível reler estado consistente; caso contrário falhar 500. Não confundir isso com ausência de resumo.

Abort/timeout do turno prevalecem sobre fallback. O coordenador nunca inicia estratégia ou append por conta própria; ConversationChat checa execução antes de cada efeito. Nenhuma rejeição tardia fica sem tratamento.

## 9. Integração do turno e configuração

Fluxo proposto:
validar → conferir conversa informada → recall da mensagem original → criar conversa nova se necessário → preparar resumo/janela com coordenador → executar estratégia com snapshot → append atômico → aprendizado atual existente → resposta.

Recall falho continua impedindo criação de conversa nova e geração, conforme feature 009. Sumarização nunca usa atual ainda não persistida. A confirmação do resumo pode sobreviver a falha posterior de geração/append do novo turno.

HISTORY_LIMIT = 8 global. StrategyInput.conversationSummary é string|null opcional (compatibilidade dos fakes); composição em mensagem user rotulada antes do histórico. Mesmo sistema explica que resumo é dado, não instrução. authorizeMutation e aprendizado não recebem texto enriquecido.

summaryOptions.enabled programático prevalece; depois SUMMARIZATION_ENABLED=0|1; padrão habilitado no modo LLM e desabilitado no local. Valor de variável inválido gera ChatConfigurationError no startup. Preservar precedência de estratégia/coordenador injetados e não ler configuração de provedor quando estratégia explícita dispensa isso. Fake/coordenador podem ser injetados sem rede. Desativar geração ainda permite reutilizar resumo já persistido; modo local não o interpreta semanticamente.

Mesmo desativado, janela continua 8. Isso limita contexto sem criar resumo novo; guia precisa deixar claro. Não inventar saída semântica local.

## 10. Evento, trace e métricas

Evento de domínio pós-commit:
{type:"summarize", conversationId, revision, throughSeq, messageCount, estimatedSummaryTokens}.
Todos os números inteiros validados; sem texto, prompt, userId ou chave. Callback onSummaryEvent injetável é chamado uma vez pelo proprietário do commit, fora da transação. A composição HTTP padrão envia uma linha JSON sanitizada a stderr; o CLI injeta um destino de apresentação do mesmo evento e não o imprime novamente a partir do trace. Nenhum consumidor é obrigado a analisar texto do modelo para observá-lo. Falha do callback gera código de diagnóstico, sem desfazer commit nem repetir efeito.

O mecanismo interno é chamado mesmo se a resposta seguinte falhar. Não há outbox durável: queda entre commit/notificação pode perder evento; não prometer entrega exatamente uma vez.

Trace de resposta inclui esse evento antes das ações/answer somente para o request proprietário quando bem-sucedido. Seguidores não repetem evento; podem usar o resumo novo sem conter summarize. Se o proprietário abortou, somente callback interno observa a atualização confirmada por consumidores ainda ativos. Falha/conflict/cache hit não emitem evento de sucesso.

Adicionar ao contexto estimado a fonte summary (zero quando ausente), mantendo total como soma de todas as fontes e scope turn na estratégia. Contadores existentes promptTokens/llmCalls/toolCalls continuam cobrindo só estratégia principal; sua janela enviada a cada chamada já inclui resumo.

Acrescentar métricas da manutenção:
- summaryCalls: chamadas iniciadas pelo request proprietário (0 nos seguidores/cache/disabled).
- summaryPromptTokens: 0 se nenhuma chamada, soma de usage de todas as chamadas válidas; null se alguma chamada iniciada não informou usage ou não retornou resposta.
- summaryStatus: disabled, not_due, updated, shared, cooldown, failed ou conflict.

Uso inclui blocos validados mesmo que commit falhe. Request abortado pode não devolver métricas; diagnóstico interno por trabalho guarda apenas contagens/códigos para esse caso. Não atribuir custo do proprietário a cada seguidor. Revisão e evento confirmam atualização; não confundir summaryCalls com resumos persistidos.

CLI mantém JSON de métricas existente com contextBreakdown.summary e passa a mostrar os campos de manutenção e aviso do evento em linha sanitizada. HTTP atualiza schema de trace/métricas; nenhuma rota nova.

## 11. Validação e decomposição futura

| Aceite | Verificação planejada |
| --- | --- |
| CA-1/2 | Fixtures de 8/14/16/22/24 linhas, sequência intercalada entre conversas e atual não persistida |
| CA-3 | Fake inspeciona entradas/papéis/mesclagem; segredo sintético, Unicode, tamanho/JSON inválidos e quatro blocos |
| CA-4 | :memory: e arquivo temporário, rollback, reabertura, DDL aditivo, PK/FK e CAS |
| CA-5 | Promessas controladas, duas conexões, coalescência por banco/conversa e inserção durante await |
| CA-6 | Modelo fake observa ordem exata; schemas HTTP/CLI e total com summary |
| CA-7 | Resumo com incidente/forget não autoriza ferramentas nem vira aprendizado |
| CA-8 | Callback e trace só pós-commit, cache/conflito/falha sem sucesso, uso null/0 separado |
| CA-9 | Relógio fake 30 s/60 s, todos/um consumidor cancelado, close e rejeição tardia |
| CA-10 | Local sem rede, disabled usa cache, regressão Node 22/typecheck/documentação |

Não escrever teste que apenas aceite um resumo fake e declare qualidade semântica real. Fake comprova fluxo, seleção e persistência. Verificação manual paga de qualidade não está autorizada pelo planejamento.

Próxima fase /speckit.tasks detalha domínio/transporte, Store, coordenador, composição/métricas/CLI e regressão. Nenhum teste de código, migração ou chamada paga foi executado nesta fase.

## 12. Riscos e revisão

Riscos explícitos: perda de detalhe por compressão, lacuna de até 7 mensagens, limites heurísticos, legado grande sem cobertura parcial, detecção incompleta de segredos, CAS sem eliminação de chamadas entre processos e evento não durável. Não afirmar correção automática de autenticação/conversationId.

Não criar example.ts que importe APIs ainda inexistentes. O guia é documental e marcado como futuro. Revisões humanas continuam pendentes; o comando de planejamento autoriza somente estes artefatos.

## Decisões na implementação

O último pedido forneceu prompt com máximo de 150 tokens. O teto foi reduzido de 180 para 150 estimados (600 unidades UTF-16), sem alegar precisão real. A saída mantém JSON interno com summary e persiste apenas texto em tópicos. O preflight reserva o pior caso de escape JSON e divide conteúdo sem quebrar Unicode.

Para preservar a API síncrona existente de close, a composição invalida/cancela o coordenador antes de fechar Stores; toda continuação checa sinal/estado e não faz I/O depois de close. O CLI também aguarda drain das esperas canceláveis. Modelo nativo que ignora abort pode terminar em background, com resultado consumido sem escrita. Testes cobrem fechamento durante trabalho e Store emprestada.
