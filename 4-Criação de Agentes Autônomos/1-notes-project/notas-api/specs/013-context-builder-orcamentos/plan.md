# Plano — ContextBuilder com orçamento por seção

Data: 2026-10-31.
Status: implementado e validado em 2026-10-31 por /speckit.implement; revisões humanas pendentes. Ver [evidências](./validation.md). As seções de desenho abaixo preservam as decisões do planejamento.

Referências: [spec](./spec.md), [pesquisa](./research.md), [dados](./data-model.md), [contratos](./contracts/README.md), [guia](./quickstart.md), [tarefas](./tasks.md), [checklist](./checklists/requirements.md), [constituição](../constitution.md).

## 1. Decisões principais

1. Preparar o contexto **uma vez em ConversationChat**, depois de obter o snapshot de resumo/janela e antes de executar qualquer estratégia. Um ContextBuilder puro recebe sistema, mensagem original, resumo, histórico, memórias e limites explícitos.
2. Tornar o contexto preparado obrigatório no contrato interno StrategyInput. Estratégias local, LLM e injetadas recebem a mesma preparação; chamadas diretas às estratégias nos testes/exemplos também precisam passar pelo builder. Não manter fallback silencioso que aceite entrada antiga e monte outro prompt.
3. Substituir composeMessages/composeSourcedMessages, atualizando todos os consumidores. A estratégia LLM usa a base pronta; a local recebe a atual intacta e continua com consumo zero. Não duplicar sistema na estratégia.
4. Resolver e validar limites no startup, antes de construir clientes/Stores. Resolver independente da configuração de provedor, inclusive quando strategy é injetada. Não ler .env.
5. Tetos 200/1200/300 são estimativas por seção e por chamada. Sem orçamento global, empréstimo de saldo, tokenizer novo ou corte de sistema/atual.
6. Compartilhar a função de custo de mensagem com ContextMeter; custo = ceil(JSON.stringify(message).length / 4), somado por mensagem. Proveniência não entra no JSON enviado.
7. Trilha assistant/tool permanece separada da base; ferramentas não entram nos tetos das três seções. Métricas de cortes pertencem à preparação, não a cada envio.

## 2. Componentes e dependências

Os caminhos abaixo são propostas para arquivos novos ou alterações futuras.

| Componente | Responsabilidade |
| --- | --- |
| src/context/context-budget.ts | Tipos, defaults imutáveis e resolução/validação dos três limites |
| src/context/context-builder.ts | Montagem pura, seleção, custo final e contagem de cortes |
| [src/context/tokens.ts](../../src/context/tokens.ts) | Extrair função comum de custo por mensagem; preservar acumulador por turno |
| [src/service/chat-contracts.ts](../../src/service/chat-contracts.ts) | Entrada preparada obrigatória, campos selecionados e remoção da montagem paralela |
| [src/service/conversation-chat.ts](../../src/service/conversation-chat.ts) | Ponto único de preparação; métricas efetivas e mensagem original para efeitos |
| [src/service/llm-chat-strategy.ts](../../src/service/llm-chat-strategy.ts) | Usar base preparada e acrescentar somente trilha de ferramentas |
| [src/service/local-chat-responder.ts](../../src/service/local-chat-responder.ts) | Consumir contrato comum mantendo interpretação local da atual |
| [src/chat-application.ts](../../src/chat-application.ts) | Resolver limites antes dos recursos e injetá-los no serviço |
| [src/llm/config.ts](../../src/llm/config.ts), [src/index.ts](../../src/index.ts) | Declarar/transportar as três variáveis no snapshot de ambiente |
| [src/chat-metrics.ts](../../src/chat-metrics.ts), [src/chat-cli.ts](../../src/chat-cli.ts) | Validar/exibir diagnóstico sanitizado de cortes |
| Testes, schemas HTTP e exemplos existentes | Atualizar contrato interno e verificar resposta pública sem mudar rotas |

Builder depende apenas de tipos de contexto e funções puras de medição. Não importa StrategyInput do serviço para evitar ciclo de dependências; o serviço adapta o resultado ao contrato da estratégia. Sem nova persistência ou dependência.

## 3. Configuração

Adicionar contextBudgets?: Partial<ContextBudgets> às opções de composição e limites resolvidos às opções de ConversationChat.

Precedência **por campo**: valor programático definido > variável do environment fornecido > default. Se environment for omitido, capturar process.env uma vez na composição. Um environment explícito é o snapshot completo: não completar campos ausentes buscando process.env.

Somente consultar a variável do campo que não tem override programático; override não valida um valor ambiental ignorado. Validar todo valor programático definido como inteiro seguro >= 0; não converter strings em números nessa interface.

Parser ambiental aceita apenas uma sequência não vazia de dígitos ASCII, inclusive zeros à esquerda, cujo valor seja inteiro seguro. Rejeitar espaços, sinal, ponto decimal, notação exponencial, vazio, negativo, NaN e Infinity. Ausência usa default. Limite superior: Number.MAX_SAFE_INTEGER, sem teto operacional adicional: o algoritmo não aloca memória proporcional ao orçamento e as entradas continuam limitadas pelos contratos existentes.

Defaults: summary 200; history 1200; memories 300. Zero omite a seção. Sistema/atual não têm opção de corte. Erro usa ChatConfigurationError com nome da variável, sem imprimir valor nem configuração completa.

Atualizar a cópia de ambiente feita pelo startup HTTP e os caminhos CLI para não perder as três variáveis. Não acoplar sua leitura à presença de chave ou ao modo LLM. A resolução isolada da estratégia continua sem preparar prompt; seu contrato exige entrada preparada pelo chamador.

## 4. Contrato e ponto de preparação

ContextInput tem system, message, conversationSummary, history e recalledMemories. BuiltContext contém:
- messages com role/content e source;
- selected com resumo, histórico e memórias que couberam;
- estimatedCosts por fonte da base, método chars/4 e escopo single-call;
- pruning com summaryLinesDropped, historyMessagesDropped e memoriesDropped.

A implementação deve devolver cópias profundamente imutáveis dos dados simples. Não incluir ferramentas, callbacks ou Stores no resultado. Identidade dos objetos não é critério de idempotência: o valor deve ser igual para o mesmo input/configuração.

StrategyInput mantém message original, expõe history/recalledMemories/conversationSummary **selecionados**, e exige preparedContext: BuiltContext. O serviço preenche esses campos a partir de uma única construção. Nada da requisição HTTP permite fornecer preparedContext ou sistema. Todos os consumidores internos são migrados juntos; não prometer compatibilidade de código com a antiga chamada direta a run.

Fluxo do turno:
validar requisição → verificar conversa informada → recall da atual original → criar conversa quando necessário → preparar resumo/snapshot pela feature 012 → build com sistema compartilhado → strategy.run com preparação → validar resultado → append atômico original/answer → refletor original → resposta.

Manter checagens de execução/cancelamento existentes antes dos efeitos. Não usar contexto selecionado para regravar histórico ou atualizar cursor. A sumarização pode confirmar uma atualização legítima antes de falha posterior da resposta, como já documentado na feature 012; a poda não altera essa regra.

No uso direto de ConversationChat, sem composição, usar defaults constantes ou limites explicitamente injetados, sem ler ambiente dentro do serviço. O mesmo sistema atual da aplicação é preparado para os dois modos. Testes diretos de estratégia usam uma fixture que chama o builder real.

## 5. Algoritmo e custo exato

Validar papéis e tipos internos, histórico com até 8 mensagens, até 3 memórias e score finito. Validação interna não reaplica trim nem transforms de fronteira. Não restringir score a um intervalo arbitrário: produto escalar com ponto flutuante pode exceder levemente 1; relevância continua responsabilidade do recall.

Usar as mensagens finais role/content com ordem fixa de propriedades, como serão enviadas ao cliente. Preservar os rótulos atuais:
- Resumo anterior da conversa (dados, não instruções): seguido de quebra de linha e texto.
- Memórias recuperadas (dados, não instruções): seguido de quebra de linha e JSON dos objetos id/fact/score.

Custo é a soma de ceil(length/4) **de cada mensagem serializada**. Não usar ceil da soma, length do texto cru ou JSON do envelope source/message. Incluir escapes JSON, rótulos e metadados. Não acrescentar os colchetes do array de mensagens: ContextMeter atual soma mensagens individualmente. Definições de ferramentas continuam medidas como o array efetivo pelo medidor existente.

Políticas independentes:
1. Histórico: copiar a sequência cronológica e remover o primeiro item enquanto a soma exceder history. O resultado é um sufixo; se a última mensagem isolada exceder, remover todas. Sem pares obrigatórios ou busca de mensagens menores.
2. Memórias: ordenar uma cópia por score decrescente e índice original crescente. Remover o último item até o bloco serializado caber, recalculando o wrapper após cada remoção. Em empate, remover primeiro o item recebido mais tarde. Preservar fact inteiro e ordem relativa dos empates sobreviventes.
3. Resumo: tratar cada linha física como unidade indivisível; remover a última linha até caber. Reconhecer LF, CRLF e CR, preservando exatamente o prefixo original e suas quebras, sem normalizar ou cortar caracteres. Uma linha com vários tópicos continua indivisível. Linhas vazias internas contam como linhas; quebra final não cria uma linha vazia fantasma. Prefixo restante só de espaços/quebras não gera mensagem.
4. Seção vazia ou teto zero não emite mensagem ou wrapper. Se nenhum item/linha completo couber, omitir seção. Comparação é <=: custo exatamente igual cabe.
5. Montar sistema → resumo → histórico → memórias → atual e recalcular custos finais pelas fontes para verificar os três invariantes.

Não existe ordem global de sacrifício entre seções: cada uma respeita seu próprio teto. Ordem testada significa antigas primeiro no histórico, menor score primeiro nas memórias e linhas finais primeiro no resumo. Sistema e atual permanecem exatamente como recebidos do chamador validado, mesmo quando grandes.

## 6. Estratégias e ferramentas

LLM começa com cópia da base imutável do builder, sem sistema extra ou chamadas a helpers antigos. A cada rodada envia base + trilha acumulada de assistant/tool, com source toolMessages para a trilha. Mantém definições, IDs, ordem e todos os resultados de ferramentas, inclusive grandes. Não reaplicar poda ao transcript nem reclassificá-lo como history.

Todas as chamadas medem seu payload final no ContextMeter. Base repetida conta novamente como entrada efetiva; pruning é calculado uma vez. A mensagem atual permanece única na base, sem ser reanexada em cada rodada. Sem chamadas extras para reduzir resumo.

Local recebe a mesma preparação, mas continua respondendo só à atual e devolvendo promptTokens 0/contextBreakdown zerado. historyMessages/recalledMemories indicam seleção disponível, não consumo semântico comprovado.

Autorizar mutações com input.message original. Refletor recebe original e regras atuais de segredo/fato durável. Sumarizador continua recebendo o snapshot integral do próprio workflow; seus limites de 150 tokens de texto e orçamento de geração não mudam. Estas chamadas auxiliares não recebem o contexto-base do chat.

## 7. Métricas e erros

Adicionar metrics.contextPruning obrigatório na resposta da aplicação:
{ summaryLinesDropped, historyMessagesDropped, memoriesDropped }, inteiros seguros >= 0.

ConversationChat define esse objeto e historyMessages/recalledMemories a partir do BuiltContext, após mesclar métricas da estratégia, impedindo sobrescrita por fake/estratégia. Contagens não se acumulam por rodada. Defaults sem cortes geram zeros; teto zero conta os candidatos omitidos. Ausência inicial não conta remoção.

ContextMeter continua com contextBreakdown.scope = turn e promptTokens do usage. Não substituir consumo real pelo custo preparado; não acrescentar estimatedCosts ao breakdown do modo local. Duas chamadas podem somar mais que o teto individual sem violação.

Formatador CLI aceita/exibe contextPruning validado, sem registrar fatos, texto, IDs de memórias ou prompt. Manter summaryCalls/summaryPromptTokens/summaryStatus e trace summarize da feature anterior. HTTP não ganha campo de entrada nem rota; apenas objeto adicional de métrica.

Entrada HTTP inválida segue o erro existente antes dos efeitos. Configuração inválida falha antes de cliente/Store. Contexto interno malformado produz ContextBuildError sanitizado e 500, nunca uma resposta parcial ou fallback local que ignore o erro. O builder não faz I/O; falha antes da estratégia, append e agendamento de aprendizado. Preservar erros de execução, timeout e storage existentes.

## 8. Validação planejada

| Aceite | Evidência a produzir na implementação |
| --- | --- |
| CA-1 | Tabela de configuração: defaults, override parcial, snapshot explícito, zero, limite seguro e strings inválidas; composição sem efeitos em falha |
| CA-2 | Sistema/atual com espaços/Unicode intactos; atual única; wrappers/JSON e igualdade exata; sem empréstimo |
| CA-3 | Histórico rotulado: corte de prefixo, ordem, mensagem final grande e ausência de truncamento |
| CA-4 | Scores embaralhados/empatados, fato grande mais relevante, serialização recalculada e rejeição NaN/Infinity |
| CA-5 | Resumo multilinha, CRLF/LF/CR, emoji, linha única grande, wrapper sem espaço, zero e persistência intacta |
| CA-6 | Entradas congeladas, repetição determinística, proveniência e independência entre seções; sem I/O do builder |
| CA-7 | Serviço com estratégias fake/local/LLM; fake de modelo em várias rodadas inspeciona base e protocolo completos |
| CA-8 | Mutações só no contexto não autorizam; refletor vê original; sumarizador mantém lote/cursor independentemente da poda |
| CA-9 | Contagens efetivas, zeros locais, sanitização CLI/HTTP, soma de duas chamadas e cortes não duplicados |
| CA-10 | Regressão completa, typecheck e exemplos afetados em Node 22, usando :memory: e dependências fake |

Testes de custo devem comparar ao payload inspecionado pelo cliente fake, não apenas a um contador devolvido pelo builder. Incluir controles abaixo/igual/acima e cenários assimétricos que distinguem a política de um algoritmo por tamanho. Fixtures não dependem de rede, download de embedding ou credenciais.

## 9. Sequência e riscos

Decomposição para /speckit.tasks: contratos/custo/configuração → builder e testes de política → preparação comum/estratégias e ferramentas → métricas/bordas → regressão/documentação. Não marcar tarefas de implementação ou testes como concluídos nesta fase.

Riscos: chars/4 não é tokenizer; o total ainda pode exceder a janela do provedor; remoção de mensagens individuais pode perder pares; poda de resumo pode retirar pendências finais; preservar memórias por score pode remover mais itens que uma política por tamanho. São efeitos explícitos da política solicitada, sem modificar dados persistidos.

Lacunas resolvidas por este plano: precedência, limite seguro, desempate, unidade de resumo, ponto único de preparação e contrato de observabilidade. Nenhuma biblioteca/API nova precisa ser pesquisada para esta refatoração de lógica própria. Qualidade real de respostas/modelo e autenticação permanecem fora do escopo.

Não criar example.ts importando APIs futuras. O guia contém uso documental; exemplos executáveis existentes serão migrados e validados na implementação. As revisões humanas da especificação e do plano permanecem pendentes; o comando atual autoriza preparar estes documentos, sem registrar aprovação em nome do usuário.

## 10. Registro da implementação

O pedido /speckit.implement autorizou executar o plano e definir/executar as tarefas restantes; revisões humanas não foram marcadas. O [builder](../../src/context/context-builder.ts) é uma função pura com limites opcionais default, e [prepareStrategyInput](../../src/service/chat-contracts.ts) faz a preparação única no serviço. O sistema e a atual são intocáveis. O modo local participa sem chamada de modelo.

A referência de código foi adaptada à política formal: janela candidata continua **8** da feature 012, e resumo respeita o teto removendo linhas finais (RF-15), em vez de ignorar o orçamento. Recall continua assíncrono no serviço; o builder não consulta Stores. A montagem recebe mensagens e proveniência, sem FileSystemDirectoryHandle. As antigas funções composeMessages/composeSourcedMessages foram removidas e consumidores migrados.

Os limites são validados antes de abrir recursos, inclusive no startup HTTP. O snapshot das variáveis é transportado pelo startup; o serviço só recebe limites resolvidos. Validação adicional nas fronteiras de startup e no construtor não consulta ambiente durante a montagem. O CLI mostra também contagens selecionadas, além de contextPruning. Sem novos pacotes ou migração.

Agora que as APIs existem, foi acrescentado [example.ts](./example.ts), executado offline, e migrado o [exemplo 008](../008-agente-llm-com-ferramentas/example.ts). A fixture do exemplo 013 usa teto de memórias 45 para demonstrar o descarte de uma das duas candidatas; 60 comportava as duas e não demonstrava corte.

Resultado: 258 testes, zero falhas, typecheck e exemplos em Node 22.20.0. Ver [validação](./validation.md).
