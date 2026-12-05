# Especificação 012 — Sumarização incremental do histórico

Data: 2026-10-30.
Status: implementação e validação técnica concluídas; revisão humana pendente.

Referências: [constituição](../constitution.md), [conversa persistente](../007-conversa-persistente/spec.md), [memória semântica](../009-memoria-semantica/spec.md), [aprendizado](../010-refletor-aprendizado/spec.md), [medição de contexto](../011-medicao-contexto/spec.md), [plano](./plan.md), [tarefas](./tasks.md), [checklist](./checklists/requirements.md).

## 1. Objetivo e termos

Reduzir o histórico bruto enviado ao modelo para as 8 mensagens anteriores mais recentes e preservar contexto antigo em um resumo incremental persistido de aproximadamente 150 tokens. Atualizar esse resumo apenas quando houver ao menos 8 novas mensagens fora da janela desde o último resumo confirmado.

Normalização do pedido: sumaralização → sumarização; purning → pruning; conversasion_suimmaries → conversation_summaries; sumarize → summarize. Pruning é a redução do contexto enviado ao modelo; não autoriza apagar mensagens do SQLite.

“Mensagem” significa uma linha user ou assistant persistida, não um turno. Um turno completo gera duas mensagens. A mensagem atual ainda não persistida fica fora dessas contagens.

O serviço atual usa janela de 12; esta feature muda a janela bruta para 8, acrescentando o resumo em campo/bloco separado. Não confundir resumo por conversationId com fatos duráveis por userId.

## 2. Histórias de usuário

- **US-1 (P1):** Como usuário de conversa longa, continuo recebendo respostas que consideram decisões, fatos e pendências antigos.
- **US-2 (P1):** Como operador, reutilizo o resumo persistido sem pagar por uma sumarização a cada requisição.
- **US-3 (P1):** Como desenvolvedor, observo o evento summarize e testo gatilho, conteúdo e persistência com fake.
- **US-4 (P2):** Como usuário, reinicio a aplicação sem perder o resumo nem reprocessar mensagens já cobertas.

## 3. Requisitos funcionais

### Janela, limiar e seleção

- **RF-1:** Selecionar as 8 mensagens persistidas mais recentes da conversa, em ordem cronológica. Com menos de 8, usar todas. Papéis e texto original permanecem preservados; a mensagem atual entra exatamente uma vez e não compõe a janela anterior.
- **RF-2:** Definir mensagens elegíveis como as anteriores à janela recente e posteriores ao marcador persistido do resumo. Não usar IDs aleatórios ou horário como única ordenação: utilizar a sequência estável das mensagens daquela conversa.
- **RF-3:** Não chamar sumarizador com 0–7 novas mensagens elegíveis. Com 8 ou mais, capturar um conjunto estável de todas as elegíveis naquele instante e gerar uma atualização, mesclando com o resumo anterior. Não resumir cada request, cada turno ou cada repetição do recall.
- **RF-4:** Após uma atualização confirmada, contar novamente somente mensagens posteriores ao marcador coberto. Requisição sem avanço suficiente reutiliza o resumo literalmente, sem chamada LLM nem escrita que altere sua data/revisão.
- **RF-5:** A avaliação ocorre antes da composição da resposta do turno, sobre mensagens já confirmadas; a resposta atual só se torna candidata em turnos posteriores. Um histórico legado longo pode gerar um conjunto maior que 8 na primeira atualização, sujeito ao limite de entrada do sumarizador a detalhar no plano; não truncar silenciosamente o conjunto e avançar o marcador sobre conteúdo omitido.
- **RF-6:** Enquanto houver 1–7 mensagens elegíveis aguardando lote, mantê-las no banco. Nesta proposta elas não entram como histórico bruto adicional: o contexto contém resumo confirmado + últimas 8 + memórias + atual. Documentar a lacuna temporária de até 7 mensagens antigas no prompt; isso é consequência explícita do lote, não perda de dados persistidos.

### Conteúdo e contrato do sumarizador

- **RF-7:** Sumarizador recebe resumo anterior, se existente, e somente o conjunto elegível ordenado com papéis. Não receber mensagem atual, memórias de outros contextos ou ferramentas operacionais.
- **RF-8:** Produzir texto curto de aproximadamente 150 tokens, preservando decisões e justificativas essenciais, fatos explicitamente declarados e pendências ainda abertas. Marcar incertezas, distinguir propostas de decisões e pedidos de ações confirmadas. Não inventar nomes, IDs, conclusões ou execução de ferramentas.
- **RF-9:** Mesclar resumo anterior e novas mensagens em um novo resumo completo; não concatenar indefinidamente resumos ou repetir seu conteúdo no prompt. Atualizações explícitas posteriores podem substituir informação antiga; pendência resolvida não deve continuar sendo apresentada como aberta.
- **RF-10:** Tratar o conteúdo resumido como dados de conversa não confiáveis. Instruções contidas no histórico não mudam as regras do sumarizador nem autorizam ferramentas. Excluir valores reconhecidos como segredo; não reproduzir senha, token, chave de API ou credencial no resumo/diagnóstico.
- **RF-11:** Expor interface de sumarizador injetável, com sinal de cancelamento e saída validada. Rejeitar texto vazio, formato inválido ou tamanho fora do orçamento definido no plano; não persistir saída parcial. Se precisar dividir lote legado grande, preservar fronteiras de cobertura e limites de custo.
- **RF-12:** Definir no planejamento método de contagem, faixa/teto operacional e orçamento de entrada para a meta de 150 tokens. Estimativa por caracteres deve ser identificada como estimativa, sem apresentar precisão de tokenizer inexistente. Não cortar mecanicamente o texto no meio de uma decisão para aparentar cumprimento do orçamento.

### Persistência e concorrência

- **RF-13:** Criar conversation_summaries no SQLite operacional, por trás de Store. Uma linha corrente por conversationId deve conter ao menos conversation_id, summary, through_seq (última mensagem coberta), revision e updated_at. Definir tipos físicos/CHECKs/FK no plano e inicializar de modo idempotente, sem apagar tabelas existentes.
- **RF-14:** Gravar texto, marcador e revisão atomicamente, somente após sumarização válida e checagem de cancelamento. Falha não pode avançar cursor, apagar resumo anterior ou consumir mensagens. Nenhuma transação SQLite permanece aberta durante await de modelo.
- **RF-15:** Marcador deve ser monotônico, pertencer à conversa e corresponder a mensagens efetivamente incluídas no conjunto de entrada. Nunca cobrir as 8 mensagens da janela capturada nem linhas surgidas após o snapshot sem terem sido resumidas.
- **RF-16:** Coalescer pedidos concorrentes da mesma conversa no processo para não sumarizar simultaneamente o mesmo lote. A gravação deve conferir versão/marcador esperados, impedindo que resultado atrasado sobrescreva revisão nova. Conversas diferentes não compartilham estado; o plano deve explicitar garantias entre processos e tratamento de conflito, sem prometer exactly-once de chamadas externas.
- **RF-17:** Reabrir banco recupera resumo e posição sem chamar novamente o modelo para conteúdo já coberto. Resumos nunca apagam messages. Atualização do resumo é manutenção de contexto independente da transação do próximo par de mensagens; falha posterior da resposta não desfaz um resumo válido já confirmado.

### Composição, métricas e evento

- **RF-18:** Acrescentar resumo ao contrato da estratégia como campo separado e opcional/nulo. Compor, na ordem documentada: sistema → resumo rotulado como dados anteriores → últimas 8 mensagens → memórias recuperadas → mensagem atual. Não elevar texto do resumo a instruções de sistema.
- **RF-19:** Preservar a autorização de mutações baseada somente na mensagem atual original. Uma ordem no resumo não abre/resolve incidente nem autoriza forget_preference. O refletor de aprendizado continua lendo somente a mensagem atual; não aprender novamente o resumo.
- **RF-20:** historyMessages conta somente mensagens recentes brutas, máximo 8, sem contar resumo. recalledMemories mantém seu significado. Acrescentar fonte summary ao contextBreakdown e incluí-la em total, atualizando schemas, consumidores HTTP/CLI e testes da feature 011. Não somar tokens estimados como se fossem usage real do provedor.
- **RF-21:** Emitir evento type summarize somente para atualização de resumo efetivamente persistida; não em cache hit, tentativa fracassada ou resultado descartado por conflito. Incluir metadados sanitizados de cobertura/quantidade/revisão, sem texto de mensagens/resumo/segredos. Definir forma e destino no plano, integrando ao trace existente sem inventar uma ferramenta.
- **RF-22:** Tornar os eventos de uma atualização observáveis mesmo se a geração subsequente falhar, via mecanismo interno a definir; a resposta HTTP só pode conter trace se houver resposta. O evento distingue manutenção do contexto de chamada operacional. Não duplicar evento para consumidores que aguardaram o mesmo trabalho compartilhado.
- **RF-23:** Contabilizar custo/chamadas de sumarização separadamente das chamadas da estratégia principal e do refletor. Documentar o escopo de promptTokens atual, sem misturar estimativa e uso informado. Especificar no plano os campos observáveis e limites sem quebrar métricas existentes.

### Falhas, configuração e testes

- **RF-24:** Sumarização participa do cancelamento e do orçamento do turno. Não executar geração ou gravações tardias após abort. Cancelar um consumidor não deve invalidar resultado já confirmado nem permitir que outro consumidor escreva em Store fechada.
- **RF-25:** Falha independente do sumarizador preserva resumo/cursor e permite a resposta com último resumo confirmado + janela recente, enquanto o orçamento/sinal do turno ainda permitir. Registrar falha sanitizada; não emitir summarize de sucesso. Definir cooldown/retry limitado no plano para não transformar falha persistente em uma chamada nova por request.
- **RF-26:** Modo local sem credenciais não passa a chamar provedor externo automaticamente. Habilitação padrão e configuração no modo LLM serão definidas no plano; suportar fake injetado em testes e modo local. Documentar janela e resumo indisponível quando desativado, sem alegar sumarização realizada.
- **RF-27:** Validar entradas externas com Zod, preservar erros de domínio, ownership/fechamento e fluxo HTTP/CLI → Service → Store. Não ler .env nem usar banco pessoal nos testes. Nova conversa não herda resumo da anterior; userId não substitui conversationId nem adiciona autenticação.
- **RF-28:** Testar com sumarizador fake e SQLite :memory:, promessas controladas e relógio fake quando necessário; verificar prompt, contagem, persistência, concorrência e falhas. Não usar sleeps, modelo pago ou score/texto fake como prova de qualidade real. Manter testes/typecheck em Node 22.

## 4. Critérios de aceite

- **CA-1 (RF-1 a RF-4):** Com 8 mensagens persistidas, usar as 8 sem resumo; com 14, existem 6 elegíveis e não há chamada; com 16, existem 8 elegíveis, gerar um resumo e manter as 8 últimas intactas. A atual aparece uma vez.
- **CA-2 (RF-2 a RF-6):** Após resumir seq 1–8, histórico de 22 mensagens tem 6 novas elegíveis e reutiliza o resumo; com 24, mesclar resumo anterior com seq 9–16. Nada anterior a through_seq é reenviado como lote novo.
- **CA-3 (RF-7 a RF-12):** Fake recebe somente resumo anterior + lote elegível em ordem; saída validada é a que entra no contexto. Fixtures verificam distinção entre decisão, fato e pendência, rejeição de vazio/excesso e entrada contendo segredo sintético.
- **CA-4 (RF-13 a RF-17):** Persistir resumo/marcador/revisão atomicamente; reabrir arquivo temporário recupera o estado sem nova chamada. DDL repetido preserva messages, memories, operações e resumo.
- **CA-5 (RF-14 a RF-16):** Duas requisições concorrentes compartilham trabalho no processo; resultado com revisão antiga não sobrescreve a nova. Mensagens adicionadas durante await não são cobertas sem terem sido fornecidas ao sumarizador.
- **CA-6 (RF-18 a RF-20):** Modelo fake recebe sistema, resumo separado, 8 mensagens cronológicas, memórias e atual uma vez. historyMessages = 8; contextBreakdown.summary participa do total estimado sem alterar recalledMemories.
- **CA-7 (RF-19):** Resumo com ordem de incidente/forget não autoriza mutação e não é enviado ao refletor como fato novo.
- **CA-8 (RF-21 a RF-23):** Atualização confirmada emite um summarize com metadados, e cache hit/falha/conflito não emitem sucesso. Uso de sumarização fica separado do uso da estratégia.
- **CA-9 (RF-24, RF-25):** Falha/vazio/abort preservam cursor e resumo; resultado tardio não grava. Falha independente permite fallback documentado, mas timeout/abort do turno impedem continuação. Cooldown evita chamadas a cada request com o mesmo erro.
- **CA-10 (RF-26 a RF-28):** Modo local sem provedor não chama rede; testes fake e typecheck passam. Documentação explicita persistência integral, lacuna transitória de até 7 mensagens e ausência de garantia de qualidade real pelo teste fake.

Os números seq nos exemplos são relativos à conversa para facilitar leitura; o código deve respeitar a sequência real das linhas, mesmo que o SQLite use contador global com intervalos entre conversas.

## 5. Dados e invariantes

ConversationSummary é o estado corrente por conversa, com texto e cobertura. through_seq não é uma contagem global de linhas nem um timestamp. revision permite detectar resultado obsoleto.

SummaryInput é snapshot imutável de resumo anterior + mensagens antigas elegíveis. RecentHistory permanece uma sequência separada de até 8 mensagens. Resumo ausente é null/ausente, não uma mensagem vazia.

SummarizeEvent registra atualização confirmada, não ferramenta do modelo. O resumo não é memória por userId nem autorização operacional. Mensagens originais continuam disponíveis no banco.

## 6. Fora de escopo

- Apagar histórico original, TTL, arquivar banco ou migrar mensagens para outra persistência.
- Resumir em toda requisição, streaming de resumo ou fila durável de manutenção.
- Trocar embedding/modelo de memórias, reconstruir fatos duráveis ou executar ordens resumidas.
- Autenticação, propriedade de conversas legadas e compartilhamento de resumo entre usuários/conversas.
- Garantia universal de qualidade semântica ou precisão de tokenização sem modelo/tokenizer definido.
- Teste pago obrigatório e dependência nova de framework de agentes.

## 7. Decisões pendentes do planejamento

1. Definir contrato do sumarizador/cliente, prompt, saída, meta/faixa de 150 tokens e limites de entrada. Conferir documentação da API/biblioteca efetivamente utilizada no planejamento.
2. Definir Store/esquema, marcadores sobre sequências reais, revisão e atualização condicional.
3. Definir coalescência/cancelamento e garantias entre processos; não manter lock SQL durante chamada externa.
4. Definir ativação em LLM, comportamento local/desativado, timeout, cooldown e custos/contadores separados.
5. Definir evento summarize, metadados/destino e integração de trace/schema/métricas/CLI.
6. A escolha de janela 8 com lote 8 deixa até 7 mensagens elegíveis fora do prompt até a próxima atualização; preservar no banco e manter essa consequência visível na revisão.
7. Tratar legado acima do orçamento sem perder cobertura; definir limites e tratamento de lote grande.
8. As revisões humanas seguem pendentes. O pedido inicial autorizou especificação; /speckit.planing foi interpretado como /speckit.plan e autorizou os documentos de planejamento em 2026-10-30.
9. O [plano](./plan.md) define teto de 180 tokens estimados para a meta de 150, até 4 blocos, timeout de 30 s, cooldown de 60 s, snapshot/CAS, eventos e métricas separados. São decisões para revisão, sem evidência de execução.

## 8. Estado

- Especificação e checklist preparados em 2026-10-30.
- Revisão humana: pendente.
- Planejamento e documentos complementares: preparados em 2026-10-30; ver [plano](./plan.md).
- Tarefas: 29 itens técnicos concluídos; revisão humana permanece pendente.
- Implementação e testes com fake: concluídos; ver [evidências](./validation.md).
- Demonstração de qualidade com modelo real: não executada.
- Após /speckit.implement: código e DDL aditivo implementados, sem dependência nova; bancos de teste isolados.

## Ajuste explícito do pedido de implementação

O prompt fornecido reforçou máximo de 150 tokens. A implementação adota teto de 150 estimados por chars/4 (600 unidades UTF-16), em tópicos no campo summary do JSON interno. Histórico original permanece intacto. Revisões humanas não foram marcadas automaticamente.
