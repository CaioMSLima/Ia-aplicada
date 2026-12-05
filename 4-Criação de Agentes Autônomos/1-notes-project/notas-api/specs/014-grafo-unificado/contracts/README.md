# Contratos — Grafo unificado de produção

Data: 2026-11-01. Status: implementado; revisões humanas pendentes.
Referências: [spec](../spec.md), [plano](../plan.md), [dados](../data-model.md), [pesquisa](../research.md), [guia](../quickstart.md), [evidências](../validation.md).

## POST /chat

Corpo estrito: { userId, message, conversationId?, strategy? }.

Validações anteriores continuam. strategy aceita somente react, planExecute ou reflect. Não recebe null, vazio, outro tipo, aliases ou campos internos. Entrada inválida retorna 400 antes de recall, criação ou chamadas de modelo.

| Modo | strategy | Resultado |
| --- | --- | --- |
| llm com grafo | ausente | Contexto → decisão estruturada → caminho escolhido → resposta |
| llm com grafo | identificador válido | Contexto → registro de override sem inferência → caminho explícito → resposta |
| local | ausente | Interpretador determinístico, sem LLM e uso zero |
| local ou adaptador legado | identificador válido | 422 CHAT_STRATEGY_UNAVAILABLE antes de efeitos |
| Qualquer | inválido | 400 VALIDATION_ERROR |

Strategy vale só no turno; não persiste como preferência. Não é query string e não substitui mode. mode permanece local/llm, mesmo quando um override evita a chamada do roteador no grafo LLM.

Exemplo de entrada válida:

~~~json
{
  "userId": "operador",
  "message": "Planeje a consulta e liste os serviços",
  "strategy": "planExecute"
}
~~~

## Sucesso e trace

Resposta mantém answer/action/data/mode/conversationId/metrics. Cada evento trace contém node. No grafo, route e answer aparecem exatamente uma vez.

metrics.route e metrics.routeReason projetam, respectivamente, route e reason desse mesmo evento. Os campos aparecem tanto no automático quanto no override; não há nova inferência ou justificativa divergente. No modo local/legado sem evento route, não são inventados. O CLI exibe somente pares válidos de rota e motivo público.

~~~json
{
  "type": "route",
  "node": "roteador",
  "route": "planExecute",
  "reason": "Estratégia escolhida explicitamente pelo cliente.",
  "override": true
}
~~~

Automático usa override false e motivo público seguro da rota; override true usa a frase acima. A justificativa livre do modelo não é exposta. O schema do modelo permite reason opcional; route é obrigatório. Motivo presente vazio ou maior que 240 unidades UTF-16 é inválido.

| Evento | node aceito |
| --- | --- |
| summarize | contexto |
| route | roteador |
| action | react, executarPlano ou reflect |
| observation | ferramentas |
| answer | resposta ou local |

CallId, ferramenta, status e metadados do resumo são preservados. Summarize só aparece após commit, no pedido proprietário. CLI apresenta route/node e as métricas, evitando duplicar summarize já mostrado pelo callback. Não há novo comando CLI para selecionar estratégia.

## Estratégias

react alterna geração e ferramentas até resposta. planExecute gera plano sem ferramentas e depois executa com ferramentas. reflect produz rascunho com consultas se necessário e faz uma revisão final sem novas ferramentas. Plano e revisão inválidos falham sem executar chamadas operacionais escondidas.

Todos compartilham autorização pela mensagem original, IDs vistos e uma tentativa mutante no turno. Nenhuma estratégia concede autorização adicional ou refaz um incidente para produzir outra resposta.

## Métricas e limites

llmCalls e promptTokens incluem roteador e geração. Override não conta chamada de roteamento. Usage ausente torna promptTokens null. O custo estimado usa payloads finais: instrução/tabela em system; JSON Schema em toolDefinitions; planos/rascunhos/protocolo em toolMessages. Estimativa chars/4 não é faturamento real.

Tetos continuam 10 chamadas LLM, 20 ferramentas e 180 segundos, incluindo preparação. Sumarização/aprendizado preservam suas métricas separadas; contextPruning conta uma seleção do builder, não reenvios.

## Erros e efeitos

| Condição | HTTP/código |
| --- | --- |
| Entrada inválida | 400 VALIDATION_ERROR |
| Strategy indisponível no modo | 422 CHAT_STRATEGY_UNAVAILABLE |
| Conversa inexistente | 404 CONVERSATION_NOT_FOUND |
| Roteamento/saída/provedor inválidos | 502 LLM_PROVIDER_ERROR |
| Limite de execução/recursão | 422 CHAT_EXECUTION_LIMIT |
| Prazo do turno | 504 CHAT_TIMEOUT |
| Contexto, memória, banco | Tradução existente |
| Cliente desconectado/cancelado | Espera encerrada; sem novos efeitos, conforme transporte atual |

Envelope mantém { error: { code, message, details? } }. Não expor corpo upstream, chave, prompt, reason livre ou estado interno. Não fazer retry/fallback do turno.

O par original/answer só é confirmado após sucesso validado. Falha do roteador não chama estratégia/ferramentas ou confirma o par. Criação da conversa, resumo já confirmado e efeitos anteriores de ferramentas podem sobreviver; não existe rollback global.

## Interfaces internas e compatibilidade

[ChatStrategy](../../../src/service/chat-contracts.ts) continua suportando callers legados. TurnRunner recebe ChatInput validado, callback de preparação e ChatExecution, retornando PreparedChatTurn e StrategyResult. No caminho de produção, o nó contexto chama o callback uma vez.

[RouteModel](../../../src/llm/route-model.ts) recebe mensagens com proveniência e signal/medidor; retorna decisão desconhecida para validação e promptTokens normalizado. O adaptador real chama withStructuredOutput; fakes podem ser injetados por options.routeModel.

options.strategy continua objeto programático; strategy no corpo HTTP é string. options.modelClient injeta geração; testes de automático precisam também de routeModel fake ou do transporte fake do adaptador, evitando rede.

Não foram publicadas rotas extras ou OpenAPI parcial. Os schemas Zod e o JSON Schema final do SDK são exercitados nos [testes de transporte](../../../src/llm/route-model.test.ts).
