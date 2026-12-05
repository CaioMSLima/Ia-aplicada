# Especificação 011 — Medição de contexto por turno

Data: 2026-10-30.
Status: implementada em 2026-10-30 sob comando explícito de implementação; revisão humana final pendente.

Referências: [constituição](../constitution.md), [chat com ferramentas](../008-agente-llm-com-ferramentas/spec.md), [memória semântica](../009-memoria-semantica/spec.md), [aprendizado](../010-refletor-aprendizado/spec.md), [checklist](./checklists/requirements.md).

## 1. Contexto e problema

O operador precisa observar o consumo real de tokens de entrada de cada turno de `/chat` e entender quais fontes contribuem para o contexto. As métricas atuais incluem chamadas e latência, mas o contrato do cliente de modelo não propaga usage. O projeto usa um cliente próprio do OpenRouter e não declara LangChain como dependência.

Normalização proposta do pedido: `src/contex/tokens.ts` → `src/context/tokens.ts`; `estimateIkens` → `estimateTokens`; `contextBreackdow` → `contextBreakdown`; `LamgChain` → LangChain. O estimador solicitado usa caracteres/4. Esses nomes são requisitos solicitados, não autorização para antecipar a implementação.

O script `conversa-longa.sh` não foi localizado na árvore inspecionada; sua criação faz parte do escopo caso não exista na fase de implementação.

## 2. Histórias de usuário

- Como operador, quero ver `promptTokens` real por turno, para acompanhar consumo sem confundir heurística com uso reportado.
- Como desenvolvedor, quero uma decomposição estimada por fonte, para identificar o peso de histórico, memórias e ferramentas.
- Como operador, quero executar uma conversa longa e ler a contagem de cada turno, para observar a evolução do contexto.
- Como mantenedor, quero testes determinísticos sem provedor pago, para validar cálculos e propagação das métricas.

## 3. Requisitos funcionais

- **RF-1:** Disponibilizar `estimateTokens` no módulo solicitado normalizado, com resultado inteiro não negativo equivalente a arredondar para cima o número de caracteres dividido por quatro. Texto vazio retorna zero. A convenção proposta de caracteres é o comprimento da string JavaScript; não afirmar equivalência a um tokenizer real.
- **RF-2:** Propagar usage real reportado pelo provedor nas respostas intermediárias de ferramentas e finais. Se LangChain for a integração escolhida após esclarecimento, usar seus metadados reais de entrada; não substituir valores reais pela heurística.
- **RF-3:** Expor `metrics.promptTokens` em respostas bem-sucedidas de `/chat`, como soma dos tokens de entrada de todas as chamadas do modelo necessárias à resposta daquele turno. Não acumular turnos anteriores nem incluir reflexão ou consolidação assíncrona.
- **RF-4:** Quando todas as chamadas possuírem contagem válida, publicar a soma inteira não negativa, preservando zero real. Quando alguma chamada não informar contagem válida, publicar `promptTokens: null`; não divulgar soma parcial como total real. No modo local sem chamadas, publicar zero.
- **RF-5:** Expor `metrics.contextBreakdown` com estimativas identificadas como tal por fonte: instrução de sistema, histórico efetivamente enviado, memórias recuperadas, mensagem atual, definições de ferramentas e mensagens do ciclo de ferramentas (chamadas e observações). Fontes ausentes valem zero.
- **RF-6:** O breakdown representa a soma estimada das entradas de todas as chamadas do turno, com o mesmo escopo temporal de `promptTokens`. Contexto reenviado em nova chamada conta novamente. Uma mensagem pertence a uma única fonte em cada chamada; a mensagem atual não pode ser também contada como histórico.
- **RF-7:** Informar o total estimado como soma das estimativas por fonte. Não exigir igualdade entre esse total e o usage real: serialização, overhead e tokenização do provedor podem diferir. Medir apenas conteúdo efetivamente enviado, não todo o histórico persistido ou todas as memórias disponíveis. No modo local sem envio ao modelo, as estimativas de contexto enviado são zero.
- **RF-8:** Usage ausente ou inválido não deve transformar resposta válida em erro de chat. Rejeitar para fins de contagem valores negativos, fracionários, não finitos ou de tipo incorreto. Não converter ausência em zero.
- **RF-9:** Preservar o envelope e as métricas existentes, conteúdo das respostas, janela de histórico, recall, limites, cancelamento e políticas de ferramentas. As métricas não expõem textos, argumentos, memórias, credenciais ou payloads brutos.
- **RF-10:** Disponibilizar `conversa-longa.sh` para executar múltiplos turnos sequenciais reutilizando a mesma conversa e imprimir o número do turno e `promptTokens` de cada resposta. Exibir ausência de usage como indisponível; falhas HTTP, conexão e resposta inválida devem ser visíveis e encerrar com código diferente de zero, sem inventar contagem.
- **RF-11:** O script não incorpora segredos e deve documentar pré-requisitos e forma de execução. Não exigir monotonicidade do consumo: janela de histórico, ferramentas e recall podem alterar a contagem.
- **RF-12:** Incluir testes unitários do estimador, testes do adaptador com usage simulado, agregação em múltiplas chamadas, isolamento entre turnos, breakdown e contrato HTTP. Verificar também saída por turno e falhas do script com servidor fake, sem credenciais nem chamadas pagas. Manter a suíte e a verificação de tipos passando na implementação.

## 4. Critérios de aceite em EARS

- **CA-1 (RF-1):** Quando o estimador receber textos com comprimento 0, 1, 4, 5 e 8, o sistema deve retornar respectivamente 0, 1, 1, 2 e 2; testes devem fixar também a convenção para acentos e emojis.
- **CA-2 (RF-2 a RF-4):** Quando um turno produzir duas respostas de modelo com usage de entrada 100 e 140, o sistema deve retornar `promptTokens: 240`, incluindo a chamada que solicitou ferramentas.
- **CA-3 (RF-4, RF-8):** Quando uma chamada não trouxer usage válido, o sistema deve preservar a resposta e retornar `promptTokens: null`; quando o provedor informar zero válido, deve preservar zero.
- **CA-4 (RF-5 a RF-7):** Quando fixtures incluírem sistema, histórico, memórias, mensagem atual e ferramentas, o sistema deve atribuir cada trecho enviado à sua fonte uma única vez por chamada e retornar total estimado igual à soma das fontes.
- **CA-5 (RF-6, RF-7):** Quando uma segunda chamada reenviar o contexto e adicionar observações de ferramentas, o sistema deve contabilizar esse reenvio e as novas entradas, excluindo mensagens persistidas fora da janela e memórias não selecionadas.
- **CA-6 (RF-3, RF-9):** Quando houver um novo turno ou um job de aprendizado assíncrono, o sistema deve manter a contagem do turno isolada e preservar os contratos existentes sem expor conteúdos nas métricas.
- **CA-7 (RF-4, RF-7):** Quando o chat responder em modo local sem modelo, o sistema deve retornar zero para consumo real e estimativas de contexto enviado.
- **CA-8 (RF-10, RF-11):** Quando o script receber três respostas válidas da mesma conversa, ele deve imprimir três linhas identificando turno e consumo correspondente, inclusive valor indisponível; quando houver erro HTTP ou JSON inválido, deve encerrar com falha explícita.
- **CA-9 (RF-12):** Quando a implementação for validada, os testes automatizados devem comprovar esses cenários sem acesso a provedor real e a suíte e o typecheck devem passar.

## 5. Fora de escopo

- Tokenização exata local, cálculo de preço, orçamento, truncamento ou resumo automático de contexto.
- Dashboard, persistência de métricas e monitoramento externo.
- Somar tokens de saída ou custos de aprendizado ao `promptTokens` da resposta.
- Migração de biblioteca de agentes sem decisão explícita sobre a referência a LangChain.
- Alteração das políticas de memória, ferramentas ou autorização.

## 6. Questões em aberto

1. Implementação adotou a proposta do plano: usage real do cliente OpenRouter atual, sem adicionar LangChain. Pergunta reiterada durante implementação sem resposta registrada; a escolha é uma suposição de execução declarada, não uma confirmação humana. Se LangChain for indispensável, requer adaptação posterior.
2. Propostas para revisão: normalização dos nomes, arredondamento para cima, comprimento JavaScript, total por turno (todas as chamadas) e `null` para total real incompleto. Nenhuma dessas propostas implica aprovação humana.
3. O script não foi encontrado. Planejamento deverá definir sua localização, pré-requisitos e execução em Bash no ambiente Windows, respeitando o contrato acima.

## 7. Referência documental e estado das fases

A documentação oficial do [LangChain sobre mensagens](https://docs.langchain.com/oss/javascript/langchain/messages), consultada via Context7 em 2026-10-30, descreve `usage_metadata.input_tokens` e metadados opcionais. A [integração OpenRouter](https://docs.langchain.com/oss/javascript/integrations/chat/openrouter) também demonstra esse campo. Isso não comprova presença de LangChain no projeto nem garante usage em toda resposta.

- Especificação, planejamento e tarefas preparados nas fases anteriores; revisões humanas individuais não foram presumidas.
- Implementação solicitada explicitamente pelo usuário em 2026-10-30; [tarefas](./tasks.md) atualizadas com progresso verificado.
- Estimador, usage OpenRouter, métricas por turno/fontes e script implementados. Compatibilidade: estratégia LLM personalizada sem instrumentação recebe promptTokens e contextBreakdown null; local padrão emite zeros.
- Testes: npm test passou com 202 testes, zero falhas/ignorados, incluindo script em Git Bash; npm run typecheck passou. Nenhuma chamada paga utilizada.
- Revisão humana final e confirmação específica da opção OpenRouter versus LangChain permanecem abertas.
