# Especificação 013 — ContextBuilder com orçamento por seção

Data: 2026-10-31.
Status: implementado e validado em 2026-10-31; revisões humanas pendentes. Ver [evidências](./validation.md).

Referências: [constituição](../constitution.md), [medição de contexto](../011-medicao-contexto/spec.md), [sumarização](../012-sumarizacao-historico/spec.md), [plano](./plan.md), [tarefas](./tasks.md), [checklist](./checklists/requirements.md).

## 1. Objetivo e termos

Centralizar a montagem do contexto das estratégias de resposta em src/context/context-builder.ts, com orçamentos configuráveis por seção, preservando integralmente instruções de sistema e mensagem atual.

Normalização: src/contex/contex-builder.ts → src/context/context-builder.ts, aproveitando o diretório context já existente; pronpt → prompt. “Todas as estratégias” inclui as atuais llm/local e qualquer nova estratégia de resposta integrada à aplicação. Não manter um caminho alternativo que monte o prompt de resposta ignorando o builder.

Orçamentos padrão em tokens estimados:
- CONTEXT_BUDGET_SUMMARY = 200.
- CONTEXT_BUDGET_HISTORY = 1200.
- CONTEXT_BUDGET_MEMORIES = 300.

Sistema e mensagem atual são intocáveis. Não há teto global novo nem autorização para truncar os dois quando sua soma exceder o contexto do provedor.

## 2. Estado atual e histórias

A estratégia LLM monta sistema + composeSourcedMessages e acrescenta mensagens de ferramentas a cada rodada. O histórico atual tem até oito mensagens, o resumo é persistido por conversa e as memórias retornam top-3 por relevância. ContextMeter usa chars/4 sobre mensagens serializadas, acumulando as entradas efetivamente enviadas em todas as chamadas do turno.

O modo local interpreta apenas a mensagem atual e não envia prompt ao modelo. Essa distinção deve permanecer verdadeira.

- **US-1 (P1):** Como usuário, mantenho instruções e pedido atual completos quando o contexto cresce.
- **US-2 (P1):** Como operador, configuro tetos independentes para resumo, histórico e memórias.
- **US-3 (P1):** Como desenvolvedor, garanto que estratégias diferentes seguem a mesma composição e os mesmos cortes.
- **US-4 (P1):** Como desenvolvedor, uso tetos baixos e fakes para comprovar que mensagens antigas e memórias menos relevantes são removidas primeiro.

## 3. Requisitos funcionais

### Builder e configuração

- **RF-1:** Disponibilizar ContextBuilder puro e testável no caminho normalizado, sem rede, SQLite ou leitura de ambiente dentro da função de montagem. Receber entradas/configuração explícitas; composição resolve e valida o ambiente uma vez.
- **RF-2:** Centralizar a montagem dos prompts de TODAS as estratégias de resposta. composeMessages/composeSourcedMessages existentes devem delegar ao builder ou ser substituídos com atualização de consumidores; nenhuma estratégia pode reconstruir sistema/histórico/resumo/memórias por conta própria.
- **RF-3:** Usar as três variáveis CONTEXT_BUDGET_SUMMARY, CONTEXT_BUDGET_HISTORY e CONTEXT_BUDGET_MEMORIES, com defaults 200/1200/300. Valores válidos são inteiros decimais seguros >=0. Ausente usa default; vazio, negativo, fracionário, NaN/Infinity ou fora do inteiro seguro geram erro de configuração no startup, sem fallback silencioso.
- **RF-4:** Zero desabilita a seção correspondente. Permitir configuração tipada injetada para testes; precedência e limite superior operacional, se necessário além de inteiro seguro, serão definidos no plano. Não ler .env, alterar variáveis globais ou exigir dependência nova de tokenizer.
- **RF-5:** Aplicar tetos independentes, sem transferir sobra entre seções. Um limite de histórico baixo não pode consumir orçamento de memórias nem provocar corte na mensagem atual.

### Contagem e integridade

- **RF-6:** Reutilizar a estimativa chars/4 identificada como tal. Calcular custo sobre a representação final de cada mensagem serializada, incluindo role, rótulos, delimitadores, JSON dos fatos e metadados enviados. Somar os custos por fonte conforme ContextMeter; não validar só o texto cru e ultrapassar teto com wrappers.
- **RF-7:** Por chamada ao modelo, custo estimado de summary <= orçamento de resumo; history <= orçamento de histórico; memories <= orçamento de memórias. Se até o wrapper de uma seção exceder seu teto, omitir a seção inteira sem deixar mensagem vazia ou marcador solto.
- **RF-8:** Preservar byte a byte o conteúdo recebido de sistema e mensagem atual após a validação externa já existente, bem como seus papéis e ordem. Builder não aplica trim, normalização, resumo ou corte nesses textos. A atual aparece exatamente uma vez.
- **RF-9:** Não confundir orçamento com limite real do tokenizer ou garantia de caber na janela do provedor. Sistema, atual, definições/mensagens de ferramentas também consomem tokens e podem superar a capacidade externa. Falha do provedor permanece erro sanitizado; nunca “resolver” essa falha truncando seções intocáveis.
- **RF-10:** Montagem deve ser determinística, não mutar arrays/objetos de entrada e ser idempotente para o mesmo input/configuração. Retornar contexto selecionado, mensagens com proveniência de seção e contagens sanitizadas do que foi removido; não logar texto privado.

### Política de cortes

- **RF-11:** Histórico candidato continua sendo o snapshot de até oito mensagens da feature 012. Se exceder orçamento, remover mensagens inteiras a partir da mais antiga até caber. Preservar ordem cronológica do sufixo restante; não pular mensagem mais nova para encaixar outra antiga menor.
- **RF-12:** Não cortar conteúdo de uma mensagem histórica no meio. Remover uma linha user/assistant conta como uma mensagem removida; não exigir remoção em pares por decisão implícita. Caso nem a mais recente caiba, o histórico pode ficar vazio.
- **RF-13:** Para memórias, remover fatos inteiros começando pelo menor score até o bloco final caber. Nunca truncar fact para preservar quantidade. Recalcular serialização/custo após cada remoção; a ordem de corte é por relevância, não por tamanho ou ordem arbitrária da lista.
- **RF-14:** Empates de score precisam de ordem estável documentada, preservando a ordem determinística recebida do recall quando possível. Dados sem score finito ou contexto malformado devem ser recusados/validados no contrato interno, não tratados como relevância alta.
- **RF-15:** Resumo tem teto padrão 200 estimados, distinto do teto de geração da feature 012 (150 estimados). O wrapper faz parte do orçamento. Com teto menor, remover tópicos/linhas finais inteiras até caber, preservando o prefixo de tópicos; se nenhum tópico/linha couber, omitir. Não gerar outro resumo, cortar Unicode no meio ou inventar texto para fazer caber.
- **RF-16:** Cortes são apenas na cópia enviada como contexto. Não apagar/alterar messages, memories, conversation_summaries, through_seq ou revision. Reduzir o orçamento não dispara nova sumarização/reflexão nem altera limiares de recall/dedup.

### Estratégias, ferramentas e composição

- **RF-17:** Preservar ordem sistema → resumo selecionado → histórico selecionado → memórias selecionadas → atual. Papéis existentes de resumo/memórias continuam de dados user rotulados, sem elevar conteúdo a instrução de sistema.
- **RF-18:** A estratégia local deve participar da preparação comum sem passar a consultar LLM ou interpretar fatos/resumo. Receber a mensagem atual original intacta; métricas de consumo de modelo continuam zero no modo local. Não apresentar contexto preparado como se tivesse sido enviado a um provedor.
- **RF-19:** Em rodadas com ferramentas, todas as chamadas ao modelo continuam usando contexto-base montado pelo builder. Definições e protocolo assistant/tool são preservados integralmente, com associação de call IDs e ordem; não podem ser cortados por tetos de histórico/memórias. Não reclassificar resultados de ferramentas como histórico para fazê-los desaparecer.
- **RF-20:** Reutilizar contexto-base já preparado é permitido. Se reconstruir em rodadas seguintes, usar o mesmo builder, manter resultado idempotente e não duplicar a mensagem atual/resumo. A escolha do ponto único de preparação será definida no plano, sem dupla poda oculta entre serviço e estratégia.
- **RF-21:** Preservar autorização de mutação somente pela mensagem atual original, nunca por contexto podado/enriquecido. Redução de contexto não autoriza abrir/resolver incidente ou esquecer preferência. Refletor continua lendo só a atual; sumarizador usa seu próprio lote/snapshot e não recebe uma cópia podada como se fosse histórico integral.
- **RF-22:** Prompts auxiliares de reflexão/sumarização não são estratégias de resposta e conservam seus contratos/orçamentos próprios. Não injetar janela/memórias do chat nesses jobs. Caso usem a infraestrutura comum, fornecer somente as seções do próprio workflow e preservar suas regras de entrada intocável.

### Métricas, falhas e validação

- **RF-23:** ContextMeter deve medir o que efetivamente foi enviado após os cortes, com as mesmas fontes e método. historyMessages e recalledMemories passam a refletir o contexto selecionado fornecido à estratégia, mantendo máximos 8 e 3; não contar itens removidos.
- **RF-24:** Diferenciar limites por chamada de métricas acumuladas por turno. Após duas chamadas, contextBreakdown.history pode superar 1200 mesmo que cada chamada tenha respeitado esse teto. promptTokens continua vindo do usage; nunca somar contagem estimada como uso real ou afirmar economia exata de tokens faturados.
- **RF-25:** Expor contagens de itens/tópicos removidos em resultado de preparação/diagnóstico sanitizado, sem mensagens/fatos. Definir contrato público de observabilidade no plano; não multiplicar a contagem de cortes só porque a mesma base foi reenviada ao modelo.
- **RF-26:** Atualizar schemas, composição HTTP/CLI, fakes e exemplos afetados; manter erros de domínio, cancelamento e orçamento de execução existentes. Entrada/configuração inválida não deve provocar chamada ao modelo nem escrita de memória/histórico.
- **RF-27:** Cobrir tetos baixos e zero, custos dos wrappers, igualdade exata, Unicode, scores empatados, várias rodadas com ferramentas e todas as estratégias com testes determinísticos/fakes, sem rede ou credenciais. Manter testes e typecheck passando em Node 22.

## 4. Critérios de aceite

- **CA-1 (RF-1 a RF-5):** Ambiente ausente resolve 200/1200/300; valores válidos/zero são aceitos e inválidos falham antes de efeitos. Testes injetam configurações sem mudar process.env global.
- **CA-2 (RF-6 a RF-9):** Com tetos insuficientes para as seções opcionais, sistema e atual permanecem exatamente iguais e a atual aparece uma vez. Custo final dos wrappers e conteúdo respeita cada teto; teto global inexistente não causa truncamento escondido.
- **CA-3 (RF-11, RF-12):** Com histórico rotulado e orçamento baixo, são removidas as mensagens mais antigas; o restante é sufixo cronológico intacto. Mensagem recente grande não é substituída por antiga menor nem cortada parcialmente.
- **CA-4 (RF-13, RF-14):** Com memórias de scores distintos em ordem embaralhada e orçamento baixo, menor score é removido antes dos maiores. Empates repetem resultado estável; nenhum fact é truncado.
- **CA-5 (RF-7, RF-15):** Com resumo de vários tópicos e orçamento reduzido, saem os tópicos finais inteiros; zero ou wrapper que não cabe omite seção. Resumo persistido/cursor não mudam.
- **CA-6 (RF-10, RF-16, RF-17):** Repetir build com mesmo input/configuração produz mesma saída, mantendo entradas profundas inalteradas. Os cortes não escrevem Store nem chamam sumarizador/reflector; ordem e proveniência são preservadas.
- **CA-7 (RF-2, RF-18 a RF-20):** Todas as estratégias de resposta usam a preparação comum; local recebe a atual intacta e mantém consumo zero. Modelo fake em várias rodadas recebe contexto-base limitado e protocolo de ferramentas completo, sem duplicação.
- **CA-8 (RF-21, RF-22):** Instrução mutante em resumo/memória não autoriza ferramenta, e o refletor/sumarizador mantêm seus inputs próprios originais; nenhuma poda do prompt altera o lote usado para persistir resumo.
- **CA-9 (RF-23 a RF-25):** Contadores de histórico/memória representam os itens selecionados; custos por fonte são medidos após poda. Duas chamadas acumulam custos corretamente sem impor teto por turno ou duplicar contagem de cortes.
- **CA-10 (RF-26, RF-27):** Suíte/typecheck Node 22 e testes HTTP/CLI de contrato passam sem credenciais/rede. Documentação diferencia defaults, estimativa, cortes por seção e custo de ferramentas não limitado por esta feature.

## 5. Dados e invariantes

ContextBudgets contém summary/history/memories, com inteiros não negativos. Sistema/atual não possuem chave que autorize corte.

ContextInput mantém sistema e atual, resumo opcional, histórico cronológico e memórias com score. Ferramentas e suas rodadas pertencem a uma trilha protocolar separada, preservada.

BuiltContext contém mensagens selecionadas/proveniência, custos estimados finais e contagens de cortes. O plano definirá nomes/tipos e como transportar o resultado entre serviço/estratégia sem duplicar regras.

Orçamento é propriedade de uma chamada preparada; o acumulador do turno é outro componente. Preparar não equivale a enviar.

## 6. Fora de escopo

- Teto global de contexto, redução automática de sistema/atual, truncamento de tool calls/resultados e garantia de caber em qualquer provedor.
- Novo tokenizer exato, busca lexical para substituir relevância ou troca de embedding.
- Alterar persistência/resumo, aumentar janela/recall ou usar orçamento para apagar preferências.
- Chamada adicional ao modelo para recomprimir resumo que não coube.
- Estratégias novas como Plan-and-Execute, autenticação ou endpoints novos.
- Qualidade semântica real ou economia monetária comprovadas apenas por fake.

## 7. Decisões e lacunas para o planejamento

1. Escolher interface e ponto único de preparação comum; garantir cobertura das estratégias atuais/futuras sem dupla poda.
2. Fixar parser de ambiente, precedência de injeção e limite operacional superior, se necessário; sistema/atual continuam imutáveis.
3. Definir serialização/cálculo de custo exatamente compatíveis com ContextMeter, inclusive wrappers e source.
4. Fixar desempate de memórias e regra de separação de tópicos/linhas do resumo, sem corte parcial.
5. Definir contrato das contagens de cortes e atualização de historyMessages/recalledMemories no serviço/CLI.
6. Detalhar como a trilha de ferramentas reaproveita o contexto-base limitado em toda chamada sem alteração do protocolo.
7. Não tratar orçamentos acumulados por turno como se fossem limites por request ao modelo.
8. Nenhuma revisão humana está marcada; o pedido original autorizou especificação. O comando /speckit.planing posterior autorizou preparar o planejamento, sem registrar aprovação humana.

Decisões registradas em 2026-10-31 no [plano](./plan.md): preparação única no serviço com contrato obrigatório, precedência por campo, inteiro seguro sem outro teto operacional, custo compartilhado com ContextMeter, empate pelo índice de recall, corte de linhas físicas do resumo e metrics.contextPruning uma vez por preparação. O histórico de questões acima é preservado; essas lacunas de desenho foram resolvidas no planejamento.

## 8. Estado

- Especificação e checklist preparados em 2026-10-31.
- Revisão humana: pendente.
- Planejamento e documentos complementares preparados em 2026-10-31: [plano](./plan.md), [pesquisa](./research.md), [dados](./data-model.md), [contratos](./contracts/README.md) e [guia](./quickstart.md); revisão humana pendente.
- Tarefas definidas e executadas por /speckit.implement; implementação, 258 testes da suíte e typecheck em Node 22 validados. Ver [evidências](./validation.md).
- Nenhum código de aplicação, dependência ou banco foi alterado nas fases de especificação e planejamento.
