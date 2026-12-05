# Contratos 015 — Resiliência de modelo

Status: implementados sob P-1, revisões humanas pendentes. Referências: [spec](../spec.md), [plano](../plan.md), [dados](../data-model.md), [guia](../quickstart.md), [evidências](../validation.md), [contrato anterior](../../014-grafo-unificado/contracts/README.md).

## 1. Entrada/configuração

POST /chat conserva o schema, inclusive strategy opcional react/planExecute/reflect. Não aceitar modelo por requisição. Strategy é override de estratégia; não seleciona modelo. Roteador mantém schema estruturado e tabela de decisão.

OPENROUTER_MODEL é primário; OPENROUTER_MODEL_FALLBACK é opcional no modo LLM, string não vazia após trim e distinta do primário. Ausência desliga troca, não retry. Configuração inválida gera ChatConfigurationError antes de abrir recursos, inclusive por injeção. Sem .env ou consulta de capacidades no startup.

## 2. Fábrica interna

Implementação: [TurnModel/ModelSet/ModelAdapterFactory](../../../src/llm/model.ts) e [AttemptObserver](../../../src/llm/model-client.ts):

- Entradas: configuração, construtor de adaptador por ID/operação, snapshot/validador e contexto do turno (signal, orçamento, relógio, meter, nó, coletor).
- Saída: valor aceito e identidade; a fábrica encapsula registro de tentativas. Chamador não soma contagem/usage novamente.
- Erro: específico/terminal ou ModelUnavailableError no esgotamento recuperável. Nunca executar ferramentas, prepare ou persistência dentro do retry.
- Adaptadores fazem no máximo um envio por invocação; guarda do roteador é por tentativa. Retries automáticos de SDK/transporte em zero.
- modelFactory(modelId) retorna client e routeModel para cada ID. Quando informada, define os adaptadores do grafo; modelClient continua disponível aos auxiliares. Sem fábrica, hooks legados são primários. Hook opaco com reserva exige fábrica explícita, sem rede implícita.

Validar dentro da tentativa: route respeita routerSchema; plano é final não vazio até 4.000 caracteres e sem ferramentas; review é final não vazio sem ferramentas; geração admite final válido ou lote tool_calls protocolarmente válido. Saída inválida não entra no transcript nem dispara ferramenta.

IDs duplicados no mesmo lote invalidam protocolo antes dos efeitos. IDs já vistos em inferência anterior, argumentos rejeitados, ferramenta desconhecida, autorização e falha de execução seguem políticas atuais e não são gatilhos de recuperação do modelo. Preservar consumedMutation.

## 3. Matriz de falhas

Precedência: estado do turno → classificação estruturada → política. Guardar falhas das duas alternativas: withFallbacks devolve primeiro erro no esgotamento.

| Condição | Primário | Reserva / tradução |
| --- | --- | --- |
| Abort/cancelamento ou prazo global | Parar, cancelar espera. | Sem envio; manter cancelamento/504. |
| Teto de chamadas | Não admitir novo envio. | Sem envio; 422 CHAT_EXECUTION_LIMIT. |
| Rede transitória reconhecida, HTTP 408, 429 transitório ou 5xx | Um retry após 500 ms se primeira tentativa e houver orçamento. | Uma reserva após falha elegível final; esgotamento 503. |
| Saída/JSON/schema inválido, parsed null, final vazio ou protocolo inválido | Sem repetir primário; reserva direta. | Uma tentativa; nova saída inválida esgota em 503. |
| Modelo/capacidade indisponível | Sem código inequívoco confirmado para 400/404; manter terminal. 503 documentado segue categoria upstream. | Não interpretar mensagem ou remover schema/definições. Motivos específicos ficam reservados. |
| HTTP 401/403, crédito/quota permanente, payload inválido ou demais 4xx não reconhecidos acima | Terminal, sem retry. | Sem reserva; LLM_PROVIDER_ERROR/502 sanitizado. |
| Configuração, entrada, conversa inexistente, Store, ferramenta | Fora da recuperação de modelo. | Tradução atual; sem novo envio. |
| Falha opaca do adaptador sem descritor transitório | Terminal. | LLM_PROVIDER_ERROR/502 sanitizado, por compatibilidade; fora da fronteira do adaptador, tradução atual de erro interno. |

Não usar regex em mensagem do provedor para classificar capacidade/modelo inexistente. A lista implementada usa 408/429/5xx numéricos, inclusive código documentado de erro embutido no payload HTTP 200. 400/404 desconhecidos são terminais. Motivos model_unavailable/unsupported_capability não são emitidos por heurística. TypeError só é rede quando lançado pelo fetch; códigos reconhecidos na cause: ECONNRESET, ETIMEDOUT, ENOTFOUND, EAI_AGAIN e ECONNREFUSED. Serialização/validação não são rede.

Falha terminal da reserva prevalece sobre esgotamento transitório anterior: primário 5xx e reserva 401 terminam em 502, sem novo envio. Prazo/limite/cancelamento prevalecem sobre ambas. Sem reserva e falha elegível esgotada, 503. Não expor corpo bruto ou classificar antes de consultar o signal.

## 4. Sucesso e trace

metrics.modelUsed é string do modelo da resposta final válida: ID efetivo validado ou configurado quando ausente. Reserva só no roteador seguida de resposta primária publica ID primário. Plano não determina identidade; review substitui draft. Alias não garante backend conhecido. Modo local publica null, sem fallback.

Exemplo documental de evento, não trace completo:

```json
{
  "type": "fallback",
  "node": "react",
  "inferenceId": 2,
  "fromModel": "modelo-primario",
  "toModel": "modelo-reserva",
  "reason": "upstream",
  "primaryAttempts": 2
}
```

Preservar route/action/observation/answer/summarize e sua causalidade. Falha do modelo não troca strategy nem gera outra route para substituir decisão válida. Override evita inferência de roteamento. Campos estritos em [dados](../data-model.md).

## 5. HTTP de falha e CLI

Exemplo documental de 503:

```json
{
  "error": {
    "code": "MODEL_UNAVAILABLE",
    "message": "Os modelos de IA estão indisponíveis no momento."
  },
  "diagnostics": {
    "trace": [{
      "type": "fallback",
      "node": "roteador",
      "inferenceId": 1,
      "fromModel": "modelo-primario",
      "toModel": "modelo-reserva",
      "reason": "rate_limit",
      "primaryAttempts": 2
    }]
  }
}
```

Mensagem fixa; diagnostics opcional só quando reserva realmente começou. Sem reserva, mesmo error sem diagnostics. Evento representa ativação, não sucesso. Falha não contém answer, métricas de sucesso ou modelUsed.

Preservar 400/404/422/504 e demais traduções atuais. Erros conhecidos de inferência, prazo e limite recebem a projeção validada após fallback sem mudar status/código; cancelamento preserva projeção no erro, sem forçar resposta HTTP em transporte encerrado. Sem Retry-After novo, retry do pedido HTTP inteiro ou reenvio automático da mensagem.

CLI mostra erro sanitizado e eventos de diagnostics.trace quando houver; sucesso mantém trace e formata modelUsed pela whitelist. Sem cause, stack, corpo do provedor ou atualização fictícia de conversationId em erro.

## 6. Orçamento e efeitos

Cada envio conta em llmCalls, mede mensagens/schema/ferramentas e finaliza uso uma vez. Envio sem usage válido torna promptTokens null; recusa antes do envio não conta. Não recalcular pruning nem misturar auxiliares.

Após ferramenta mutante, recuperar somente a próxima inferência usando observações atuais, IDs vistos, autorização original e flag consumida. Só final válido permite append do par e aprendizado conforme fluxo atual. Efeitos anteriores podem sobreviver a 503: sem promessa de rollback ou reenvio automático do turno.
