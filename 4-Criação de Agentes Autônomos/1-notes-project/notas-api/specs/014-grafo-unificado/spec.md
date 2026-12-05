# Especificação 014 — Grafo unificado de produção

Data: 2026-11-01.
Status: implementado e validado em 2026-11-01 por solicitação /speckit.implement. Revisões humanas permanecem pendentes. Ver [evidências](./validation.md).

Referências: [constituição](../constitution.md), [ContextBuilder](../013-context-builder-orcamentos/spec.md), [agente com ferramentas](../008-agente-llm-com-ferramentas/spec.md), [plano condicional](./plan.md), [tarefas condicionais](./tasks.md), [checklist](./checklists/requirements.md).

Pedido original: “Grafo unificado: production-graph.ts: nós contexto, roteador, as 3 estratégias com nós e resposta. Roteador: withStructuredOutput (rote, reason); tabela no prompt; evento route e campo node em todo evento de trace. /chat: strategy opcional (se vier é override no trace)”.

Normalizações propostas: “reposta” → “resposta”, “nodeem” → “node em” e “rote” → “route”. A saída estruturada é tratada neste rascunho como { route, reason }; a normalização foi informada ao usuário junto à pergunta Q-1.

## 1. Contexto e problema — estado inicial

Atualmente, a aplicação escolhe uma estratégia na composição, por configuração ou injeção, antes de receber a mensagem. Existem apenas duas implementações de ChatStrategy: [LocalChatResponder](../../src/service/local-chat-responder.ts) e [LlmChatStrategy](../../src/service/llm-chat-strategy.ts). O modo local é um interpretador determinístico; o modo LLM tem um ciclo de ferramentas. Não foram encontrados três algoritmos de estratégia nem um grafo de produção. O [manifesto atual](../../package.json) também não declara LangChain/LangGraph.

A [entrada do chat](../../src/domain/conversation.ts) aceita userId, message e conversationId opcional; strategy ainda não é aceito. O [trace](../../src/domain/llm.ts) contém action, observation, answer e summarize, sem identificação obrigatória de nó.

A feature deve tornar explícito o percurso contexto → roteador → estratégia selecionada → resposta em um grafo unificado, permitir seleção automática por turno e permitir ao cliente sobrepor a escolha através de strategy. O trace deve explicar qual caminho foi usado e onde cada evento ocorreu.

O nome production-graph.ts e o uso de withStructuredOutput são restrições técnicas explícitas do pedido, não escolhas novas desta especificação. Localização do arquivo, bibliotecas, versões, estado, arestas, schemas concretos e integração com o cliente existente pertencem ao planejamento.

**Lacuna inicial resolvida no pedido de implementação:** as três estratégias são react, planExecute e reflect. O catálogo e a tabela agora usam esses identificadores. O modo local permanece um modo de execução independente, sem LLM.

## 2. Histórias de usuário

- **US-1 (P1):** Como usuário do chat, quero omitir strategy e receber uma resposta pela estratégia adequada ao meu pedido, para não precisar escolher o algoritmo.
- **US-2 (P1):** Como cliente da API, quero informar strategy por turno, para controlar a estratégia executada e reconhecer essa decisão no trace.
- **US-3 (P1):** Como desenvolvedor, quero representar contexto, roteador, nós das três estratégias e resposta no mesmo grafo, para acompanhar e testar o percurso completo.
- **US-4 (P1):** Como operador, quero um evento route com motivo e um campo node em cada evento, para entender a decisão e localizar ações, observações e resposta.
- **US-5 (P1):** Como mantenedor, quero preservar contexto, autorização, persistência e limites existentes, para introduzir roteamento sem perder garantias do chat.

## 3. Requisitos funcionais

### Grafo e contexto

- **RF-1:** Disponibilizar o grafo de produção no caminho pedido na implementação, [production-GraniteSpeechProcessor.ts](../../src/graph/production-GraniteSpeechProcessor.ts), contendo contexto, roteador, nós das três estratégias e conclusão. Uma fachada que apenas escolhe execuções opacas sem representar os passos não satisfaz o pedido.
- **RF-2:** Em cada turno bem-sucedido, preparar o contexto antes do roteamento e executar exatamente uma estratégia efetiva, convergindo para uma única resposta final. Repetições internas previstas na estratégia podem ocorrer; outras estratégias não devem ser executadas especulativamente.
- **RF-3:** Reutilizar a preparação comum do ContextBuilder e preservar seus orçamentos, proveniência, sistema e mensagem atual intactos. A atual não pode ser duplicada pela composição do grafo. Prompts auxiliares de roteamento não autorizam recompor ou podar de forma divergente o contexto de resposta.
- **RF-4:** Representar os passos próprios de cada estratégia por nós identificáveis. Nomes e granularidade estão registrados no [plano atualizado](./plan.md), incluindo planejamento, ferramentas e revisão. Toda estratégia do domínio público deve ter um caminho reconhecível no grafo; a existência de um nó genérico “estratégia” não basta.

### Roteador e tabela de decisão

- **RF-5:** Quando strategy estiver ausente, o roteador deve usar withStructuredOutput para obter uma decisão validada com route e reason opcional, conforme o exemplo posterior do usuário. route deve pertencer a react/planExecute/reflect. Quando presente, reason deve ser texto não vazio com até 240 unidades UTF-16. O trace público usa uma justificativa segura predefinida para a rota, sem publicar texto livre do modelo.
- **RF-6:** Incluir explicitamente no prompt do roteador uma tabela com uma linha por estratégia: identificador aceito, finalidade/condições de uso e sinais ou exemplos representativos do pedido. A tabela deve definir como resolver sobreposições e como escolher uma rota quando não houver um sinal específico. O catálogo fechado gera as três linhas; desempate prioriza plano/sequência dependente, depois revisão/análise e por fim react. Não basta apresentar somente um enum.
- **RF-7:** Tratar mensagem, histórico, resumo e memórias como dados do usuário, sem permitir que seu conteúdo redefina a tabela ou o domínio de rotas. A decisão escolhe o fluxo; não concede autorização de escrita.
- **RF-8:** Validar a decisão antes de entrar em qualquer estratégia. Rota desconhecida, route ausente, reason presente mas vazio, resposta malformada ou falha do provedor devem encerrar o turno com erro sanitizado segundo as convenções existentes, sem fallback silencioso ou execução de ferramentas. Política de tentativas limitadas, caso necessária, será definida no planejamento.

### Contrato HTTP e override

- **RF-9:** POST /chat deve aceitar { userId, message, conversationId?, strategy? }. A ausência de strategy ativa seleção automática no modo em que o grafo estiver disponível. Os campos existentes continuam com as mesmas validações; esta feature não cria parâmetro de URL.
- **RF-10:** Validar strategy com Zod na fronteira como valor do conjunto fechado das três estratégias. Valor desconhecido, vazio, null ou de tipo incorreto deve retornar 400 antes de recall, chamadas ao modelo, criação de conversa ou outros efeitos. Não tratar valor inválido como ausência.
- **RF-11:** Quando strategy válido for informado, ele deve determinar a estratégia efetiva daquele turno. Não chamar o modelo do roteador para tomar uma decisão que será descartada. A passagem lógica pelo roteador deve registrar a seleção explícita como override.
- **RF-12:** O override pertence somente à requisição atual: não deve alterar configuração global, ser persistido como preferência ou definir automaticamente a estratégia de turnos seguintes. Strategy não substitui mode; a compatibilidade com CHAT_MODE=local é a questão Q-2.

### Trace

- **RF-13:** Emitir exatamente um evento público de type route em cada turno roteado com sucesso, antes dos eventos da estratégia. Incluir node do roteador, route efetiva, reason breve e indicador booleano override. Na seleção automática, override é false; na seleção explícita, true e o motivo deve indicar a escolha do cliente, sem atribuí-la ao modelo.
- **RF-14:** Todo evento do trace do turno deve ter node obrigatório, com identificador estável e não vazio do nó responsável. Isso inclui route, action, observation, answer, summarize e quaisquer eventos que as três estratégias já possuam ou venham a requerer. Não usar o nó do roteador como marcador genérico para todos os eventos.
- **RF-15:** Preservar a ordem causal e os campos úteis dos eventos existentes, inclusive callId, ferramenta, status e metadados de sumarização. action/observation devem identificar os passos que propõem/executam ou observam as ferramentas; answer deve identificar a conclusão da resposta. O mesmo nó pode emitir vários eventos em um ciclo.
- **RF-16:** Identificar corretamente summarize quando ele fizer parte do trace, mesmo se a preparação for realizada por um colaborador chamado pelo nó de contexto. Não emitir atualização de resumo sem confirmação de persistência. O plano deve mapear esse evento para o nó responsável sem inventar um passo executado.
- **RF-17:** reason deve comunicar um critério de seleção, sem expor raciocínio interno detalhado, segredos, prompt completo, histórico ou fatos privados. O trace não deve repetir eventos ou alegar execução de nós não percorridos. O transporte atual de trace na resposta permanece; streaming e tracing externo não são exigidos.

### Garantias e integração

- **RF-18:** Preservar o fluxo HTTP/CLI → Service → Store, a validação de resultado, o par atômico de mensagens após sucesso e os workflows de memória/resumo. Em falha de roteamento não gravar uma resposta de assistente; atualizações de resumo já confirmadas na preparação seguem o contrato existente, sem promessa de rollback global.
- **RF-19:** Preservar autorização de mutações exclusivamente pela mensagem atual original e os guardrails existentes, independentemente da estratégia selecionada ou do override. O trace/roteador não é autorização para abrir/resolver incidentes. Efeitos de ferramentas já executadas não são desfeitos pela atomicidade das mensagens.
- **RF-20:** Aplicar os limites existentes de tempo, chamadas de modelo e ferramentas ao turno do grafo. A chamada efetiva ao roteador deve consumir orçamento e ser contabilizada, sem reiniciar limites a cada nó. Override não deve ser contado como chamada de modelo. Preservar o tratamento de cancelamento e impedir início de novos efeitos após cancelamento.
- **RF-21:** Medir o payload realmente enviado em roteamento e geração. As chamadas síncronas do roteador devem integrar as métricas do turno, sem estimar usage como consumo real ou omitir seu custo. Sumarização e aprendizado conservam a separação já documentada. O detalhamento da proveniência do prompt do roteador fica no planejamento.
- **RF-22:** Preservar answer, action, data, conversationId e métricas atuais na resposta, ressalvadas as extensões explícitas do trace/seleção. Atualizar validadores, consumidores e formatadores afetados para não descartarem node/route/override. Exemplos legados sem strategy devem continuar válidos onde o roteamento automático estiver habilitado.
- **RF-23:** Prever testes determinísticos com modelos/roteadores fake para cada caminho, override, erros de validação, eventos, limites e regressões. Os testes não devem exigir rede, credenciais ou provar qualidade semântica real do modelo.

## 4. Critérios de aceite em EARS

- **CA-1 (RF-1 a RF-4):** Quando um turno percorrer cada uma das três estratégias confirmadas, o sistema deve demonstrar os nós de contexto, roteamento, passos da estratégia efetiva e resposta no grafo, sem executar passos de outra estratégia.
- **CA-2 (RF-5, RF-6):** Quando um pedido sem strategy for enviado com uma decisão fake válida para cada rota, o sistema deve usar a saída estruturada { route, reason? } e executar a rota retornada; a inspeção do prompt deve encontrar a tabela completa das três estratégias e sua política para sobreposições/ausência de sinais.
- **CA-3 (RF-8):** Quando o roteador retornar rota desconhecida, route ausente, motivo presente mas vazio ou saída inválida, ou quando o provedor falhar, o sistema deve devolver erro sanitizado sem executar estratégia/ferramentas ou gravar o par de mensagens do turno.
- **CA-4 (RF-9 a RF-13):** Quando strategy válido for enviado para cada uma das três estratégias, o sistema deve executar o valor solicitado, dispensar a chamada ao modelo roteador e emitir um único route com override true, rota correspondente, motivo de escolha explícita e node do roteador.
- **CA-5 (RF-10):** Quando strategy tiver valor desconhecido, vazio, null ou tipo incorreto, o sistema deve responder 400 antes de efeitos e sem converter a entrada em seleção automática.
- **CA-6 (RF-12):** Quando um turno com override for seguido de outro sem strategy na mesma conversa, o sistema deve rotear automaticamente o segundo turno sem herdar a escolha anterior.
- **CA-7 (RF-13 a RF-17):** Quando o turno produzir route, ações, observações, resposta e, quando aplicável, sumarização, o sistema deve entregar node válido em todos os eventos, preservar sua ordem causal/callIds e emitir uma única decisão route e uma única resposta final.
- **CA-8 (RF-3, RF-18):** Quando o contexto exigir poda ou sumarização, o sistema deve preservar o contrato do ContextBuilder, registrar summarize somente após confirmação e salvar apenas a mensagem atual original e a resposta final no par do turno, sem inserir mensagens de decisão do roteador no histórico.
- **CA-9 (RF-7, RF-19):** Quando o contexto sugerir uma mutação sem autorização na mensagem atual, inclusive com strategy explícito, o sistema deve impedir a mutação, mantendo os guardrails existentes.
- **CA-10 (RF-20, RF-21):** Quando houver roteamento automático e chamadas de geração/ferramentas, o sistema deve contabilizar chamadas e uso reais do turno e aplicar limites compartilhados; quando houver override, não deve contar nem faturar uma chamada de decisão inexistente.
- **CA-11 (RF-20):** Quando o pedido for cancelado ou esgotar prazo/limites, o sistema deve encerrar conforme os erros existentes, sem iniciar novos passos ou repetir automaticamente o turno com efeitos.
- **CA-12 (RF-22, RF-23):** Quando a feature for implementada, o sistema deve passar nos testes de contrato HTTP/trace, nos três caminhos com fakes, nas regressões e no typecheck em Node 22 sem credenciais ou rede. A compatibilidade local mantém zero chamadas ao modelo sem strategy e rejeita override indisponível com 422.

## 5. Fora de escopo

- Estratégias adicionais além das três a confirmar, escolha de um quarto algoritmo ou mapeamento implícito entre mode e strategy.
- Novos endpoints, persistência de preferência de estratégia, autenticação, streaming ou integração obrigatória com tracing externo.
- Mudanças nos limiares de memória, lotes de sumarização, orçamentos de contexto ou regras de autorização de ferramentas.
- Escolha de bibliotecas/versões, migração integral do cliente OpenRouter ou definição de classes/estado/arestas nesta fase.
- Garantia de qualidade do roteamento real a partir de testes fake, aumento de limites ou repetição automática de ferramentas mutantes.

A inclusão dos passos específicos de cada estratégia depende de Q-1. Se alguma estratégia solicitada ainda não existir, seu comportamento precisa ser delimitado antes de estimar implementação; o pedido não constitui prova de que os três fluxos já estão implementados.

## 6. Decisões e passagem de fase

- **Q-1 — resolvida:** o pedido /speckit.implement identificou react, planExecute e reflect. ReAct alterna modelo/ferramentas; Plan-and-Execute gera um plano curto antes da execução; Reflect produz rascunho, consulta ferramentas se necessário e faz uma revisão final sem novas ferramentas.
- **Q-2 — resolvida como decisão de compatibilidade na implementação autorizada:** preservar CHAT_MODE=local sem LLM. strategy inválido retorna 400; strategy válido nesse modo retorna 422 CHAT_STRATEGY_UNAVAILABLE antes de recall/escrita. mode continua local/llm e a estratégia efetiva fica em route. Não registrar esta decisão técnica como aprovação humana do documento.
- **D-1 — normalização proposta:** Usar route em vez de rote, conforme informado ao usuário. Não manter os dois campos como aliases sem pedido explícito.
- **D-2 — proposta de comportamento:** Override válido dispensa inferência de roteamento e produz evento route com override true. Erro de roteamento não executa fallback silencioso.
- **P-1 — implementada:** caminho solicitado src/graph/production-GraniteSpeechProcessor.ts, nós em português e Annotation.Root para estado tipado; bibliotecas verificadas no [plano](./plan.md).
- **P-2 — implementada:** schemas de route/node, summarize pós-commit no nó contexto, uma tentativa de roteamento e medição compartilhada do payload final.
- **P-3 — concluída:** documentos complementares atualizados e [example.ts](./example.ts) executado offline com APIs reais.

O pedido /speckit.especify foi interpretado como a fase de especificação e segue o [comando local de especificação](../../.github/prompts/especificar.prompt.md). O comando exige perguntar sobre ambiguidades antes de finalizar; Q-1 foi apresentada e continua pendente. Na especificação foram criados marcadores para plano e tarefas. O pedido posterior de planejamento produziu os documentos condicionais registrados abaixo; a execução de tarefas e a implementação permanecem não iniciadas. Nenhuma revisão humana é marcada automaticamente.

### Referência documental consultada

Documentação oficial consultada via Context7 em 2026-11-01: [workflows e roteamento estruturado](https://docs.langchain.com/oss/javascript/langgraph/workflows-agents) e [saída estruturada de modelos](https://docs.langchain.com/oss/javascript/langchain/models). Confirma o uso de withStructuredOutput com schema para decisão de rota; não demonstra compatibilidade já implementada com o cliente atual nem define as três estratégias do produto.

## Registro do planejamento — 2026-11-01

O pedido /speckit.plain foi interpretado pelo contexto como planejamento da feature 014. Foram preparados [plano condicional](./plan.md), [pesquisa](./research.md), [modelo de dados](./data-model.md), [contratos](./contracts/README.md) e [guia](./quickstart.md), sem implementação ou aprovação humana presumida.

Q-1 continua aberta e impede fechar os três caminhos, seus identificadores e a tabela do roteador. O plano propõe preservar o modo local sem LLM e rejeitar override indisponível com 422 como solução de Q-2; a proposta não foi confirmada. P-1/P-2 foram detalhadas no planejamento com essas dependências explícitas; P-3 teve seus documentos produzidos. A compatibilidade dos pacotes novos é o gate V-1, ainda não executado.

## Registro da fase de tarefas — 2026-11-01

O pedido /speckit.task autorizou a [decomposição condicional](./tasks.md) do plano em 21 tarefas comuns/documentais, com dependências e critérios de pronto. Q-1/Q-2 não foram respondidas: as tarefas de fechamento registram esses bloqueios, e a decomposição dos passos das três estratégias será completada somente após identificação humana. Nenhuma tarefa de implementação foi executada e nenhuma revisão humana foi marcada.

## Registro da implementação — 2026-11-01

Complemento solicitado pela referência visual posterior: **RF-24:** publicar metrics.route e metrics.routeReason como projeção da decisão pública já existente no trace, no automático e no override. **CA-13:** Quando o cliente consultar .metrics | {route, routeReason}, o sistema deve devolver a rota efetivamente executada e o mesmo motivo público do evento route, sem chamada adicional ao modelo. No modo local sem roteamento, não inventar uma decisão. O CLI deve preservar esses campos somente quando o par for válido.

O usuário identificou as três rotas, forneceu o caminho src/graph/production-GraniteSpeechProcessor.ts e autorizou a implementação. Esse pedido substitui os bloqueios anteriores de identificação e autoriza executar as tarefas, sem marcar revisões humanas retroativamente.

Correções no exemplo: START/END são constantes de LangGraph, a API é addConditionalEdges, faltava contexto → roteador e a descrição Zod é describe. O evento público permanece route, conforme o requisito original, com node roteador. reason é opcional no schema do modelo; a razão pública é sanitizada por projeção em frases fixas. O caminho solicitado substitui a localização inicialmente proposta.

As 21 tarefas comuns e três tarefas específicas estão concluídas após validação. Aplicação: 292 testes e typecheck em Node 22.20.0; exemplos 008/013/014 executados e tipados. A validação conjunta de todos os exemplos encontra o rascunho preexistente da feature 002; ele foi preservado. Ver [evidências e limites](./validation.md).
