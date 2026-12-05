# Plano 011 — Medição de contexto

Data: 2026-10-30. Status: implementado sob comando explícito do usuário; revisão humana final pendente.

Referências: [especificação](./spec.md), [constituição](../constitution.md), [pesquisa](./research.md), [modelo de dados](./data-model.md), [contratos](./contracts/README.md), [roteiro](./quickstart.md), [checklist](./checklists/requirements.md).

## Autorização e pendências

O comando de planejamento do usuário autoriza preparar estes documentos. Não registra automaticamente aprovação da especificação ou resolução da dúvida sobre LangChain. O desenho principal propõe manter o cliente OpenRouter existente, pois a funcionalidade requerida não exige nova dependência. A decisão de integração deve ser confirmada antes de fechar as tarefas de implementação. Se LangChain for exigido, revisar adaptação, dependências e testes antes de implementar.

Atualização da implementação: após o comando explícito do usuário, adotada a proposta OpenRouter atual como suposição de execução informada. Não houve resposta específica sobre LangChain nem aprovação automática dos checklists. Implementadas métricas null para estratégias LLM legadas sem instrumentação; estratégias padrão local/LLM fornecem o objeto completo. Essa escolha fica para avaliação humana final.

Evidências: npm test passou com 202 testes, sem falhas/ignorados; npm run typecheck passou. Testes do script executados em Git Bash com servidor fake. O helper scripts/conversa-longa.mjs valida configuração e JSON com Zod usando o Node já instalado, sem nova dependência. A asserção antiga do teste de porta ocupada foi alinhada à mensagem de diagnóstico preexistente; a mensagem da aplicação foi preservada.

## Arquitetura e arquivos afetados

Manter HTTP/CLI → Service → Store. Não criar armazenamento de métricas nem fazer I/O no estimador.

1. `src/context/tokens.ts` e `src/context/tokens.test.ts`: estimador puro `Math.ceil(text.length / 4)`, tipos e operações puras para estimativas por fonte. Usar comprimento UTF-16 de JavaScript, inclusive emojis; texto vazio retorna zero.
2. `src/llm/model-client.ts`: acrescentar usage opcional às duas variantes de `ModelReply`, sem mudar `kind`, conteúdo ou ferramentas. Metadados normalizados com `promptTokens: number | null`. Ausência continua aceita para fakes/clientes existentes.
3. `src/llm/openrouter-client.ts` e testes: extrair `usage.prompt_tokens` separadamente da validação obrigatória de `choices`. Validar usage com Zod sem coerção; inválido/ausente produz contagem indisponível, sem rejeitar completion válida. Aplicar extração tanto em respostas finais quanto nas de ferramentas. `completeStructured` permanece fora da medição do chat.
4. `src/service/llm-chat-strategy.ts` e testes: criar acumulador exclusivo de cada execução. Antes de cada `complete`, medir o snapshot realmente enviado. Após cada resposta, somar usage válido; se faltar uma parcela, marcar total indisponível. Não compartilhar estado entre requisições.
5. `src/service/chat-contracts.ts`: definir o contrato das novas métricas e permitir compatibilidade com outras estratégias existentes. Centralizar a composição do contexto com origem de cada mensagem para não reconstruir memórias de forma divergente. `composeMessages` deve preservar seu comportamento público e o texto enviado.
6. `src/service/local-chat-responder.ts`: acrescentar métricas zeradas à resposta local, preservando métricas preexistentes.
7. `src/service/conversation-chat.ts` e testes: validar as novas métricas quando fornecidas e preservar campos atuais (`llmCalls`, `toolCalls`, `latencyMs`, `historyMessages`, `recalledMemories`). Estratégias legadas injetadas sem instrumentação devem receber padrão conservador: no modo LLM, real indisponível e breakdown indisponível, nunca estimativas fictícias. A estratégia LLM de produção e a local devem sempre fornecer as novas métricas completas. Não substituir os valores da estratégia pela contagem do histórico persistido.
8. `src/http/llm-chat-routes.test.ts`, `src/http/chat-routes.test.ts` e testes de integração pertinentes: verificar serialização e regressões. A rota não calcula tokens.
9. `scripts/conversa-longa.sh`, `src/integration/context-metrics-script.test.ts` e `README.md`: roteiro Bash sequencial, saída por turno e documentação de uso; testes com servidor HTTP fake.

Os detalhes dos tipos e a forma exata do JSON estão no [modelo de dados](./data-model.md) e nos [contratos](./contracts/README.md). A compatibilidade de estratégias legadas é uma proposta adicional a revisar: o endpoint de produção continua cumprindo os campos obrigatórios da especificação.

## Medição das fontes

Instrumentar a montagem do prompt com origem explícita, sem inferir fonte por busca de conteúdo. Manter pares internos `{ message, source }`; transformar em `ModelMessage[]` somente ao enviar. Sistema, histórico, bloco de memórias e mensagem atual conservam seus papéis e bytes atuais. Mensagens assistant com tool calls e observações de tool recebem fonte `toolMessages`.

Para cada chamada, estimar `JSON.stringify(message)` individualmente e somar na fonte correspondente. Para definições, estimar `JSON.stringify(tools)` uma vez por chamada quando não vazio; coleção vazia vale zero. Essa convenção contabiliza papéis, argumentos e identificadores enviados, mas não promete reproduzir o framing/tokenizer do provedor. Arredondar cada unidade antes da soma; não arredondar novamente o total. Não contar a resposta final como entrada da própria chamada.

Reenvios contam novamente. O breakdown acumulado deve ser comparável ao total real do turno, e não ao tamanho apenas da última chamada. Não contar metadados de transporte, credenciais ou opções de geração como fontes de contexto.

## Validação e erros

Usar schemas Zod para metadados externos e contrato de saída. Contagens são inteiros seguros não negativos; `null` representa indisponibilidade real. Validar somas para evitar overflow: total real deixa de ser disponível se ultrapassar `Number.MAX_SAFE_INTEGER`. Nenhum texto sensível é incluído em métricas ou erros.

Falha de usage não vira `LlmProviderError`; falhas obrigatórias de conteúdo/protocolo mantêm o tratamento atual. Falha/cancelamento do turno mantém o contrato HTTP de erro existente, sem métricas parciais de sucesso. Não alterar persistência, limites ou o supervisor de aprendizado.

## Script proposto

Bash, curl e Node.js 22 como pré-requisitos; usar Node para codificar/validar JSON sem acrescentar jq. Aceitar `CHAT_URL` (padrão `http://localhost:3000/chat`), `CHAT_USER_ID` e `CHAT_TURNS` (inteiro positivo, padrão 10); validar entradas antes da primeira requisição. Confirmar porta e formato de userId na implementação.

Enviar uma mensagem determinística com número do turno; obter `conversationId` da primeira resposta e reutilizá-lo nas seguintes. Usar timeout finito de conexão/total no curl, modo silencioso com erro visível e falha para status HTTP não bem-sucedido. Arquivos temporários em diretório próprio, removidos com trap; não usar eval nem interpolar mensagens em código JavaScript.

Validar JSON, `conversationId` e `metrics.promptTokens` antes de imprimir `turno=1 promptTokens=240`; `null` imprime `indisponivel`. Campo ausente/tipo inválido é erro de contrato, não indisponibilidade válida. Encerrar ao primeiro erro com diagnóstico sanitizado em stderr e código não zero; não imprimir payload bruto. Nenhuma chamada é iniciada automaticamente durante testes documentais.

## Estratégia de testes e rastreabilidade

- CA-1: unidade do estimador com vazio, limites, acentos e emoji, usando valores esperados independentes da função testada.
- CA-2/3: fetch fake no cliente com usage 0, positivo, ausente, null, string, negativo e fração, para final e tools; nenhuma completion válida deve falhar só por usage.
- CA-4/5: fake de modelo em duas chamadas, com fixtures pequenas e mensagens capturadas. Verificar fontes e total com expectativas fixas; detectar duplicação da mensagem atual e inclusão de histórico fora da janela.
- CA-6: dois turnos e duas execuções concorrentes com promessas controladas; excluir reflexão/consolidação do acumulador. Não usar sleeps para provar isolamento.
- CA-7: chat local com zeros, preservando conteúdo e campos existentes.
- CA-8: iniciar servidor fake em porta efêmera e executar Bash por processo filho; provar continuidade de conversationId, saída de três turnos, null, erro HTTP, JSON inválido e campo ausente. Servidor fake não depende de SQLite ou provedor. Verificação prévia de Bash/curl; ambiente sem essas dependências deve informar a limitação, sem alegar execução da cobertura do script. Executar essa cobertura em ambiente com pré-requisitos antes da aceitação.
- CA-9: executar `npm run typecheck` e `npm test` na raiz real do repositório; scripts estão no package.json dessa raiz, apesar da referência histórica a `1-notas-api/`.

## Decisões, riscos e trade-offs

Manter o cliente atual reduz escopo e permite mocks existentes; LangChain permanece alternativa condicionada à confirmação. Serialização JSON é reproduzível, mas sua estimativa inclui caracteres que o tokenizer pode tratar de outra forma. `null` evita representar ausência como zero, exigindo que consumidores lidem com indisponibilidade. O script usa Bash em Windows via Git Bash/WSL; não presumir a existência do runtime.

## Sequência para futura definição de tarefas

Após revisão humana: contratos/estimador → extração de usage → instrumentação da estratégia → validação/local/HTTP → script e documentação → regressões e validação final. As [tarefas](./tasks.md) foram preparadas a pedido do usuário em 2026-10-30; continuam propostas, com decisões e revisões humanas pendentes antes da implementação. Exemplo TypeScript omitido porque os módulos propostos ainda não existem e o contrato JSON já demonstra a interface.
