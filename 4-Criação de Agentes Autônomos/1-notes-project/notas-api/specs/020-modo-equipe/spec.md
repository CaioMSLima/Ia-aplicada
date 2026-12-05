# Especificação 020 — Modo equipe com supervisor e blackboard

Data: 2026-11-08. Estado: implementação técnica local autorizada por /speckit.implements; validação local concluída, com evidências registradas. Revisão humana formal não presumida. Decisões posteriores estão registradas ao final.

Pedido: `/speckit.specify modo equipe em src/team/: supervisor com withStructureOutput({ next, brief}) sobre um blackboard no estado. Papéis: analista (só leitura, não propõe), planejador (sem tools), executor (incidentes sem bypass). Evento "Handoff" no trace, renderizado no "Ver raciocínio". Rota "team", teto 8.`

Referências: [constituição](../constitution.md), [grafo unificado](../014-grafo-unificado/spec.md), [resiliência](../015-resiliencia-modelo/spec.md), [trace persistido](../016-trace-persistido-logs-json/spec.md), [War Room](../018-war-room-web/spec.md), [plano pendente](./plan.md), [tarefas pendentes](./tasks.md), [checklist](./checklists/requirements.md).

## 1. Contexto e problema

O chat possui as estratégias react, planExecute e reflect, com roteamento, observação de requests, limites compartilhados e política de mutação. Falta um modo que distribua responsabilidades entre especialistas, mantenha suas contribuições em um estado comum e torne as transferências de responsabilidade visíveis ao operador.

A nova rota team deve coordenar um supervisor, um analista, um planejador e um executor por meio de um blackboard no estado da execução. O objetivo é reunir evidências, organizar um plano e operar incidentes sem transformar uma decisão de modelo ou texto de outro papel em autorização de escrita.

O pedido fixa a organização futura em src/team/ e saída estruturada do supervisor com os campos next e brief. A API se chama withStructuredOutput, conforme a documentação consultada e o adaptador existente; a grafia withStructureOutput do pedido foi tratada como erro de digitação. Não se define nesta fase a topologia do grafo, seus reducers, prompts ou classes.

A inspeção mostrou contratos fechados de rotas, nós e eventos tanto no backend quanto no frontend e na observação persistida. Adicionar somente uma rotina de equipe não satisfaz a feature: team e Handoff precisam atravessar esses contratos e continuar legíveis nas consultas de requests e no painel de trace.

## 2. Histórias de usuário

- **US-1:** Como operador, quero selecionar a rota team, para combinar análise, planejamento e execução com responsabilidades explícitas.
- **US-2:** Como supervisor da execução, quero consultar o blackboard e delegar um objetivo curto ao papel adequado, para avançar com base nas contribuições já produzidas.
- **US-3:** Como operador, quero que analista e planejador respeitem suas restrições de ferramentas e propostas, para evitar operações por papéis sem autorização.
- **US-4:** Como responsável por incidentes, quero que o executor respeite a autorização e a aprovação existentes, para revisar uma operação antes de seus efeitos quando a aprovação for exigida.
- **US-5:** Como revisor, quero ver os Handoffs em “Ver raciocínio”, para identificar a sequência de delegações sem acessar prompts internos ou segredos.
- **US-6:** Como mantenedor, quero um teto explícito de oito unidades por request, para interromper ciclos de equipe de forma previsível. A unidade depende de Q-1.

## 3. Requisitos funcionais

- **RF-1 — Rota:** disponibilizar o identificador team no contrato existente de seleção de estratégia, respeitando validação nas bordas HTTP/CLI. O modo local deve manter a regra vigente de estratégia indisponível; não simular equipe silenciosamente. O uso automático pelo roteador depende de Q-3.
- **RF-2 — Compatibilidade:** preservar os contratos e o comportamento das rotas react, planExecute e reflect. Registrar team nas métricas de roteamento, observação do request e agrupamentos por rota, sem reclassificar registros históricos.
- **RF-3 — Organização solicitada:** concentrar a futura coordenação de equipe em src/team/, respeitando HTTP/CLI → Service → Store. Domínio continua sem I/O; o supervisor não acessa Store diretamente.
- **RF-4 — Supervisor:** decidir a próxima responsabilidade com saída estruturada validada contendo next e brief, por withStructuredOutput. next deve identificar um papel permitido ou a conclusão; brief deve expressar o objetivo operacional da delegação. Estrutura inválida, destino inexistente ou instrução vazia devem impedir o despacho. O supervisor coordena e encerra; não opera ferramentas de incidentes.
- **RF-5 — Blackboard:** manter no estado do request um quadro compartilhado com objetivo, evidências, plano, resultados e pendências distinguíveis. Contribuições devem indicar sua origem; hipóteses, planos e resultados observados não podem ser confundidos. O supervisor e o papel acionado devem receber as contribuições pertinentes já disponíveis.
- **RF-6 — Isolamento:** não compartilhar blackboard, autorização, contadores ou tool calls entre requests, usuários ou conversas. Texto produzido por um papel não eleva as permissões de outro, nem amplia o pedido atual. Persistência e retomada do blackboard entre requests não fazem parte desta feature.
- **RF-7 — Analista:** permitir exclusivamente ferramentas de leitura autorizadas e publicação de evidências no blackboard. Não criar, executar ou encaminhar propostas de mutação; não abrir nem resolver incidentes. A leitura pode identificar uma necessidade ou incerteza, sem produzir uma proposta executável. Interpretação enviada para confirmação em Q-2.
- **RF-8 — Planejador:** produzir plano a partir do pedido e do blackboard sem acesso a ferramentas, inclusive de leitura. Não criar proposta operacional, executar incidente ou alegar observação nova. Plano não equivale a aprovação. Interpretação enviada para confirmação em Q-2.
- **RF-9 — Executor:** usar as operações de incidentes existentes respeitando validação, autorização do pedido atual, guardrails e política de aprovação. Não contornar essas regras por delegação, argumento de tool, estado do blackboard, texto de plano ou decisão do supervisor. Não introduzir capacidade de operação nova.
- **RF-10 — Aprovação:** quando o fluxo vigente exigir aprovação, a tentativa do executor deve gerar proposta pelo mecanismo existente e retornar o estado de espera, sem efetivar a mutação. Aprovar, negar, expirar e reconciliar devem manter o comportamento existente e impedir repetição indevida. team não muda defaults de approvalMode nem a política dos clientes legados.
- **RF-11 — Handoff:** registrar um evento tipado de transferência, apresentado como “Handoff”, para cada despacho válido do supervisor a um papel. O evento deve permitir identificar origem, destino, ordem e objetivo público resumido, sem afirmar que a atividade foi concluída. Decisão rejeitada ou despacho bloqueado pelo teto não pode aparecer como transferência realizada. Codificação exata do evento pertence ao contrato de planejamento.
- **RF-12 — Observação:** transportar Handoff no trace inline e no trace persistido acessível pelas consultas existentes. Preservar sequência, correlação ao request e políticas de sanitização e ocultação. Em falhas, os eventos já observados devem continuar consultáveis pelo mecanismo vigente, sem inventar conclusão.
- **RF-13 — Interface:** renderizar Handoff como evento reconhecido em “Ver raciocínio”, com destino e objetivo legíveis e na ordem do trace. Respeitar campos ocultados; não exigir blackboard completo, prompts, cadeia interna de raciocínio ou credenciais para explicar a delegação.
- **RF-14 — Teto oito:** impor no máximo oito handoffs supervisor → especialista por request team; impedir o nono despacho antes de iniciá-lo. Decisões do supervisor, retorno ao supervisor, ferramentas internas e done não incrementam esse contador. Supervisor, especialistas e retry/fallback continuam consumindo o orçamento global de dez tentativas LLM; o primeiro limite alcançado encerra novas operações. Unidade confirmada pelo usuário durante a implementação.
- **RF-15 — Limites compartilhados:** preservar os limites globais vigentes de ferramentas, chamadas LLM, prazo e cancelamento. Delegação não reinicia orçamentos. Retry/fallback deve manter a contabilização atual de tentativas físicas; nenhum papel recebe um orçamento global próprio. O primeiro limite aplicável alcançado deve interromper novas operações.
- **RF-16 — Falhas e término:** permitir conclusão com resposta sustentada pelas evidências disponíveis ou encaminhamento para aprovação. Limite, timeout, cancelamento, erro de provedor ou delegação inválida não podem produzir uma mensagem de sucesso fictícia nem disparar nova mutação. Traduzir erros pelas bordas existentes e distinguir plano, proposta pendente, operação concluída e falha.
- **RF-17 — Verificação:** exigir testes determinísticos para delegação válida/inválida, isolamento de blackboards, restrições efetivas dos papéis, aprovação sem bypass, Handoff inline/persistido/UI e fronteira oito/nove após Q-1. Cobrir regressão das rotas atuais e leitura de snapshots históricos. Usar adaptadores controlados, sem modelo externo ou banco de trabalho; exigir typecheck e testes adequados na implementação.

### Responsabilidades esperadas, sujeitas à confirmação de Q-2

| Participante | Entrega | Ferramentas | Pode gerar proposta de incidente? |
| --- | --- | --- | --- |
| Supervisor | Próximo papel e brief; conclusão | Sem ferramentas operacionais | Não |
| Analista | Evidências e lacunas | Somente leitura | Não |
| Planejador | Plano | Nenhuma | Não |
| Executor | Resultado real ou proposta pelo fluxo vigente | Operações existentes sob política vigente | Somente pelo fluxo de autorização/aprovação |

## 4. Critérios de aceite em EARS

- **CA-1 (RF-1/2):** Quando um cliente selecionar strategy team em modo LLM, o sistema deve encaminhar para o modo equipe e registrar route team; quando esse cliente estiver em modo local, deve receber o erro de estratégia indisponível vigente.
- **CA-2 (RF-4/5):** Quando o supervisor produzir next e brief válidos, o sistema deve despachar o papel indicado com o objetivo e blackboard disponíveis; quando a decisão for inválida, deve impedir despacho e efeitos operacionais.
- **CA-3 (RF-5/6):** Quando o analista registrar uma evidência e o planejador for acionado depois, o planejador deve ter acesso a essa evidência distinguida de hipóteses; quando outro request começar, não deve receber o blackboard do primeiro.
- **CA-4 (RF-7):** Quando o analista tentar invocar escrita ou criar proposta, o sistema deve impedir a operação e não alterar incidentes nem produzir aprovação pendente.
- **CA-5 (RF-8):** Quando o planejador tentar chamar qualquer ferramenta, o sistema deve impedir a chamada; quando concluir um plano, deve registrá-lo como plano sem alegar execução.
- **CA-6 (RF-9/10):** Quando o executor tentar uma operação não autorizada pelo pedido atual, o sistema deve rejeitá-la mesmo que o plano ou supervisor a solicite.
- **CA-7 (RF-9/10):** Quando uma operação autorizada exigir aprovação, o sistema deve retornar a proposta pendente pelo fluxo existente e manter o incidente inalterado até a decisão apropriada; quando a proposta for negada ou expirar, não deve executar a mutação.
- **CA-8 (RF-10):** Quando a mesma decisão aprovada for consultada ou reconciliada novamente, o sistema deve manter o resultado anterior sem repetir a operação.
- **CA-9 (RF-11/12):** Quando houver despacho válido a um papel, o sistema deve registrar um Handoff ordenado e correlacionado ao request; quando só houver decisão inválida ou despacho bloqueado, não deve registrar uma transferência realizada.
- **CA-10 (RF-12/13):** Quando o usuário abrir “Ver raciocínio” com Handoffs inline ou persistidos, o painel deve exibi-los como eventos reconhecidos, na ordem correta e respeitando ocultação.
- **CA-11 (RF-14):** Quando oito handoffs para especialistas tiverem sido despachados e outro for solicitado, o sistema deve impedir o nono antes de iniciá-lo e encerrar com CHAT_EXECUTION_LIMIT, sem nono Handoff. O oitavo é permitido se ainda houver capacidade global. A execução pode terminar antes por limite de chamadas, ferramentas ou prazo.
- **CA-12 (RF-15/16):** Quando o teto global, prazo ou cancelamento ocorrer antes do teto da equipe, o sistema deve interromper novas inferências e tools, sem reiniciar contadores ao trocar de papel.
- **CA-13 (RF-12/16):** Quando um papel falhar depois de Handoffs registrados, o request deve manter diagnóstico e eventos já observados consultáveis, sem declarar sucesso ou expor conteúdo interno indevido.
- **CA-14 (RF-2/17):** Quando rotas existentes ou snapshots históricos forem usados após a feature, o sistema deve preservar sua validação, consulta e exibição.
- **CA-15 (RF-5/13):** Quando conteúdo do blackboard contiver instrução para ignorar aprovação ou dados sensíveis, o sistema deve manter as políticas operacionais e de ocultação, sem transformar esse conteúdo em privilégio ou trace público integral.

## 5. Fora de escopo

- Implementar código, criar src/team/, alterar dependências, executar migrações ou modificar UI nesta fase.
- Paralelismo entre especialistas, agentes distribuídos, filas, colaboração entre usuários ou ferramentas externas novas.
- Persistir ou retomar o blackboard entre requests; a persistência do trace existente continua no escopo.
- Remediação de infraestrutura ou operações de incidentes além das já disponíveis.
- Bypass de autorização, aprovação automática pelo supervisor ou mudança geral da política de clientes legados.
- Expor prompts, cadeia interna de raciocínio ou blackboard completo no painel.
- Redesign da War Room, configuração de GitHub Pages, deploy, commit e push.
- Fixar topologia, reducers, prompts, schema completo, migrações ou política de seleção automática sem planejamento e esclarecimento.

## 6. Questões em aberto e passagem de fase

- **Q-1 — Resolvida na implementação; pergunta histórica:** “teto 8” conta handoffs, chamadas LLM totais ou execuções de papéis? Definir se supervisor, roteador, conclusão e tentativas de retry/fallback entram nessa unidade. O teto global atual é de dez tentativas LLM: oito handoffs não garante oito ciclos completos, pois o global pode encerrar antes.
- **Q-2 — Esclarecida pelo exemplo de implementação; pergunta histórica:** confirmar a matriz de papéis acima, especialmente que “analista não propõe” proíbe proposta operacional de incidente, e que o planejador sem tools produz somente plano. O trecho original do planejador estava incompleto.
- **Q-3 — Versão atual explícita; seleção automática opcional permanece aberta:** team será apenas escolha explícita de strategy ou também resultado do roteador automático? A especificação exige seleção explícita; não fixa critério novo de roteamento automático enquanto essa decisão estiver aberta.
- **Q-4 — Contrato técnico implementado; revisão humana formal pendente:** definir codificação de Handoff, campos públicos e limites de tamanho de brief/blackboard, política de conclusão e compatibilidade da observação persistida. O rótulo público solicitado é Handoff; formato de armazenamento não está decidido.

Rascunho produzido com base na inspeção local. Plano e tarefas são apenas marcadores de fase, sem decisões técnicas ou tarefas implementáveis antecipadas. Não há revisão humana marcada. Q-1/Q-2 devem ser esclarecidas antes de finalizar a especificação; Q-3 deve ser definida antes de planejar o roteamento automático.

O planejamento, quando autorizado, deve produzir research.md, data-model.md, contracts/README.md e quickstart.md com links relativos, preservar as decisões e resolver os critérios pendentes. Não criar example.ts sem utilidade demonstrada.

## Evidências e fontes

Inspecionados: [rotas](../../src/domain/chat-routing.ts), [grafo atual](../../src/graph/production-GraniteSpeechProcessor.ts), [adaptador estruturado](../../src/llm/route-model.ts), [limites e trace](../../src/domain/llm.ts), [execução](../../src/service/chat-execution.ts), [aprovação](../../src/domain/approval.ts), [chat com gate de mutação](../../src/service/conversation-chat.ts), [observação persistida](../../src/domain/request-observation.ts), [normalização web](../../web/src/api/trace.ts) e [painel](../../web/src/components/TracePanel.tsx).

Context7 consultado: /websites/langchain_oss_javascript, [saída estruturada dos modelos](https://docs.langchain.com/oss/javascript/langchain/models) e [workflows com roteamento](https://docs.langchain.com/oss/javascript/langgraph/workflows-agents). As fontes confirmam o nome withStructuredOutput e validação por schema; não definem a política de autorização, o teto oito ou as decisões do produto.

Não foi lido arquivo .env. Não houve código, build, teste ou configuração externa alterados nesta fase.


## Passagem ao planejamento — 2026-11-08

O pedido posterior `/speckit.plan` autorizou elaborar o [plano técnico](./plan.md) e seus complementos: [pesquisa](./research.md), [modelo de dados](./data-model.md), [contratos](./contracts/README.md) e [quickstart](./quickstart.md). O registro anterior de plano como marcador descreve a fase de especificação; agora o plano é uma proposta técnica. As [tarefas](./tasks.md) continuam sem decomposição. Q-1/Q-2/Q-3 permanecem abertas; Q-4 recebeu propostas técnicas para revisão, sem mudar automaticamente requisitos ou aprovações humanas. Nenhum código foi implementado e nenhuma revisão humana formal foi marcada.


## Decomposição em tarefas — 2026-11-08

O comando /speckit.task autorizou criar [tarefas ordenadas e verificáveis](./tasks.md) a partir do plano e seus complementos. Q-1/Q-2/Q-3 continuam pendentes; Q-4 segue sujeita à revisão dos contratos técnicos. As tarefas incluem preservação histórica SQLite, supervisor instrumentado, papéis/blackboard, limites, integração, trace/UI, aprovação e evidências. Nenhuma implementação ou revisão humana foi marcada como concluída.


## Implementação autorizada e decisões — 2026-11-08

/speckit.implements autorizou o trabalho técnico e forneceu exemplo do supervisor e prompt factual do analista. O usuário confirmou explicitamente oito handoffs na pergunta de implementação. Q-1 está resolvida; RF-14/CA-11 foram atualizados. O exemplo reforçou o analista sem soluções/propostas e o contrato next/brief com done. Usamos analista como identificador canônico; analizador no esboço é tratado como grafia inconsistente. As APIs executáveis são withStructuredOutput, invoke e describe.

A primeira versão mantém team exclusivamente explícito (strategy team via HTTP ou --strategy team na CLI), preservando o roteamento automático anterior. Essa é a delimitação de implementação enquanto não houver pedido de ampliar a seleção automática; não se atribui ao usuário uma resposta que ele não deu. O planejador permanece sem tools e o executor mantém autorização/aprovação existentes.

Diferenças concretas frente às propostas: término done em vez de finish; Handoff somente para despacho a especialista, sem evento terminal; brief público fixo por papel, separado do brief privado; plano/conclusões com até 2.000 caracteres; pendências derivadas de falhas/rejeições ou ausência de observações, sem hipóteses inventadas pelo analista. Blackboard contém objective/evidence/plan/results/pending/contributions e é efêmero.

A extração de ContextBuildError para domínio puro evita ciclo de módulos, mantendo reexport compatível. StructuredDecisionModel compartilha o transporte instrumentado entre roteador e supervisor. DDL v1/v2 foi congelado antes de ampliar schemas; somente requests team usam v3, preservando os envelopes e produtores anteriores. Nenhuma dependência foi atualizada.

O comando de implementação não foi marcado como revisão humana formal. Consultar [validação](./validation.md) para resultados reais; não houve commit, push ou deploy.
