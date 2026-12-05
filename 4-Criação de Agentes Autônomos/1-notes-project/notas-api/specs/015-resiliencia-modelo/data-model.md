# Modelo de dados 015 — Resiliência de modelo

Status: implementado sob P-1, revisões humanas pendentes. Referências: [spec](./spec.md), [plano](./plan.md), [contratos](./contracts/README.md), [validação](./validation.md).

## 1. Configuração

ChatConfig discriminado: local contém só mode; llm contém mode, apiKey, model e modelFallback opcional. OPENROUTER_MODEL_FALLBACK é entrada; modelFallback é o campo interno.

No ramo LLM, Zod valida string, trim e não vazio. Só undefined significa reserva ausente. Vazio/espaços, null, número e igualdade com model após trim são inválidos. Não converter para lowercase ou impor catálogo. Local ignora campos LLM. Credencial nunca entra em trace, identidade, diagnóstico ou persistência.

## 2. Entidades efêmeras

| Entidade | Conteúdo | Invariantes |
| --- | --- | --- |
| Turno | ChatExecution, ContextMeter, contador de inferências e coletor fallback | Instância por turno, sem estado global de modelo. |
| Inferência | inferenceId, node, operação, snapshot e falhas | ID inteiro seguro positivo crescente no turno, igual em todas as tentativas. |
| Operação | route, generation, plan ou review | Validador/schema fornecido antes da primeira tentativa e preservado na reserva. |
| Tentativa | Inferência, papel primary/fallback, ordinal, modelo, estado | Primário ordinal 1/2; reserva ordinal 1; um transporte no máximo. |
| Saída aceita | Valor validado, identidade e usage | Parsed null, final vazio e protocolo inválido não são sucesso. |
| Falha interna | LlmProviderError.failure com reason/disposition; status interpretado na fronteira, uso no registro da tentativa | Retry, fallback ou terminal; ausência de descritor é terminal. Nunca serializar corpo bruto. |

Snapshot é criado uma vez por inferência; clones por tentativa preservam mensagens, ferramentas, schema e opções. Model ID é a diferença de seleção esperada. IDs técnicos do transporte podem variar. Nova inferência recebe novo ID e volta ao primário.

Estados: preparada → admitida/enviada → aceita ou falhou. Transitória primária 1 pode ir a espera → primária 2; falha elegível pode ir à reserva. Terminal, abort ou limite encerram sem nova admissão. Recusa antes do transporte não é envio. Sem alterações em Store/tabela.

## 3. Evento fallback

Schema Zod estrito incluído no discriminatedUnion de TraceEvent:

| Campo | Regra |
| --- | --- |
| type | Literal fallback. |
| node | Enum roteador, react, planExecute, executarPlano, reflect ou revisar. |
| inferenceId | Inteiro seguro positivo, sequencial no turno; não identifica usuário/conversa globalmente. |
| fromModel | ID configurado do primário normalizado, não vazio. |
| toModel | ID configurado da reserva normalizado, não vazio, distinto de fromModel. |
| reason | Enum network, rate_limit, upstream, model_unavailable, unsupported_capability ou invalid_output. |
| primaryAttempts | Inteiro 1 ou 2, contando primárias enviadas nessa inferência. |

Um evento por inferência que realmente inicia reserva, depois de admissão e antes do transporte. Motivo fechado, sem texto livre do provedor ou reason do roteador. Nó é a origem da chamada, inclusive planExecute/revisar; sem evento em contexto/ferramentas/resposta/local.

Ordem causal do array: fallback precede route em roteamento, actions do resultado ou answer final. Coletor preserva evento se o nó lança erro. Guards recusados não emitem. Não duplicar evento por SDK e grafo.

## 4. Identidade e consumo

Identidade interna: o campo model do adaptador em ModelSet é o ID configurado; effectiveModel é variável local por tentativa, informada pelo provedor e validada/normalizada não vazia, ou ausente. ModelOutcome contém value e modelUsed já projetado; não existe um segundo envelope público. Não obter identidade de texto gerado nem chamar configuração de ID efetivo.

modelUsed = effectiveModel ?? configuredModel. Métrica pública: string não vazia no sucesso LLM, null no local; validar na whitelist. Não publicar o envelope. Alias pode continuar opaco. Associar identidade à resposta candidata; review substitui rascunho, plano/rota não determinam identidade final. Falha não publica modelUsed.

llmCalls conta envios físicos admitidos. ContextMeter mede cada payload real e finaliza usage uma vez por tentativa. Uso é inteiro seguro não negativo ou null. Um envio sem usage válido torna promptTokens null irreversivelmente no turno; saída inválida com usage válido ainda conta. Recusa antes do envio não soma consumo. Context pruning continua uma vez por turno; auxiliares separados.

## 5. Diagnóstico

FallbackDiagnostics: objeto estrito com trace não vazio contendo somente fallback validado, copiado do coletor. Limitar pelo teto do turno, no máximo dez eventos com limites atuais. Sem action/observation/route/answer, dados de ferramenta, prompt, cause ou métricas parciais.

ModelUnavailableError: código MODEL_UNAVAILABLE e mensagem pública fixa. A projeção diagnostics é guardada em WeakMap para erros conhecidos (LlmProviderError/ModelUnavailableError, ChatTimeoutError, ChatExecutionLimitError e ChatCancelledError), acessível por getFallbackDiagnostics, preservando classe/status. Não anexar propriedades a terceiros nem alterar signal.reason para mascarar cancelamento. Falhas internas não são serializadas; não há persistência do registro. Motivos específicos de capacidade/modelo permanecem reservados, pois não há código inequívoco confirmado para emiti-los.
