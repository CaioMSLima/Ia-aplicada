# Contratos 020 — Modo equipe

Referências: [spec](../spec.md), [plano](../plan.md), [dados](../data-model.md), [quickstart](../quickstart.md). Implementação local autorizada; decisões finais e evidências registradas na validação. Revisões formais permanecem abertas.

## Entrada do chat

Preservar POST /chat, message/userId obrigatórios, conversationId opcional, approvalMode required opcional e strategy opcional. Acrescentar strategy team ao schema de seleção explícita. Não aceitar blackboard, next, brief ou permissões como campos externos do request. CLI agora aceita npm run chat -- --strategy team; argumentos inválidos são validados antes do startup. Antes desta feature a CLI interativa não possuía flag de seleção explícita.

Entrada ilustrativa futura:

~~~json
{"message":"Analise os alertas do checkout e prepare um plano de investigação.","userId":"u-42","strategy":"team","approvalMode":"required"}
~~~

Esse pedido não autoriza abrir incidente. Plano ou brief que peça escrita não muda essa autorização.

team em modo local mantém CHAT_STRATEGY_UNAVAILABLE. strategy omitida mantém a política automática atual até decisão Q-3. Opção desconhecida é erro de validação, não fallback.

## Contratos internos

SupervisorModel.decide recebe mensagens com proveniência e opções de tentativa/signal; devolve decisão desconhecida a ser validada, usage e metadados de modelo, no padrão do adaptador atual. A integração com TurnModel deve preservar o tipo específico de decisão, sem validar next/brief com routerSchema.

Supervisor recebe apenas os dados necessários do quadro, sem tools operacionais. Allowlists propostas:

| Papel | Tools aceitas |
| --- | --- |
| supervisor | Nenhuma |
| planejador | Nenhuma |
| analista | list_services, list_alerts, list_incidents, consultar_runbook, check_provider_status |
| executor | As cinco leituras acima, open_incident, resolve_incident |

Validar nome e argumentos de cada chamada no dispatcher antes de execute, inclusive quando o modelo inventar tool não anunciada. Retornar observação rejected/MUTATION_NOT_AUTHORIZED para tool conhecida proibida ao papel; UNKNOWN_TOOL e INVALID_TOOL_ARGUMENTS mantêm significado. Nenhuma proposta é criada para rejeição de papel.

Autorização de mutação depende exclusivamente da mensagem original validada e dos serviços atuais. Não aceitar comando de aprovação no output do supervisor. ApprovalRequired atravessa dispatcher/subgrafo e é convertido pelo serviço existente; não materializá-lo como success/error comum.

## Saídas do chat e erro

Manter envelope 200 com answer, trace e métricas existentes e envelope 202 de proposta pendente. Registrar route team e motivo público aprovado. modelUsed identifica quem gerou a resposta final; se done do supervisor gera answer, usar o modelo efetivo dessa inferência, sem inventar o modelo do executor.

| Situação | Código / comportamento existente |
| --- | --- |
| Request inválido | VALIDATION_ERROR, HTTP 400 |
| team fora de modo LLM | CHAT_STRATEGY_UNAVAILABLE, HTTP 422 |
| Teto da equipe ou global atingido | CHAT_EXECUTION_LIMIT, HTTP 422 |
| Quadro/contexto não cabe | CONTEXT_BUILD_ERROR; preservar tradução vigente na borda, conferir em teste de integração |
| Saída inválida ou destino impossível | Classificação invalid_output da política de modelo; sem despacho antes de uma decisão validada |
| Provedor primário/reserva indisponível | MODEL_UNAVAILABLE, HTTP 503 quando esgotamento recuperável |
| Falha terminal de provedor | LLM_PROVIDER_ERROR, HTTP 502 |
| Prazo | CHAT_TIMEOUT, HTTP 504 |
| Cancelamento | REQUEST_CANCELLED na observação; não prometer resposta após desconexão |
| Proposta exigida | HTTP 202 pelo fluxo atual, sem escrita |
| Falha de persistência | REQUEST_STORAGE_ERROR / REQUEST_OBSERVATION_ERROR conforme fronteira vigente |

Não acrescentar novo endpoint de aprovação ou código de domínio apenas para distinguir o papel. Confirmar mapeamentos atuais durante implementação; este plano não muda os statuses das bordas existentes.

## Trace inline e persistido

Evento ilustrativo inline futuro:

~~~json
{"type":"handoff","node":"supervisor","from":"supervisor","to":"analista","brief":"Consultar evidências dos alertas do serviço."}
~~~

Rotulá-lo Handoff na UI. O brief do exemplo é público e não contém contexto interno. Um Handoff demonstra despacho, não conclusão. Gerar exatamente um por despacho aceito, depois de verificar limites e antes da primeira operação do papel. Não gerar para done, rejeição ou retorno ao supervisor.

A projeção usa as políticas do [modelo de dados](../data-model.md). GET /requests/:id entrega snapshot v1/v2/v3 correspondente ao dado salvo, com seq e occurredAt preservados. Erros do request não devem apagar o trace observado. A UI aceita v3, payload brief ocultado e novos nós; versões históricas continuam válidas.

GET /status mantém o envelope e grupos existentes e passa a incluir team quando houver requests nessa rota. Usage agrega tentativas reais de supervisor/especialistas/retries no ledger existente, sem multiplicação por papel.

## Teto confirmado

Sem campo externo novo de orçamento: MAX_TEAM_HANDOFFS=8 limita os despachos supervisor → especialista. O usuário confirmou essa unidade durante a implementação. Retornos e done não contam; o orçamento LLM global de dez tentativas inclui supervisor e retries e pode encerrar antes. A nona transferência não é registrada nem executada.


## Registro final

Oito handoffs confirmados; seleção explícita preserva o roteamento automático anterior. O brief privado não é serializado: Handoff usa uma frase fixa aprovada por papel. Snapshots v1/v2 continuam disponíveis; somente team usa v3. Ver [validação](../validation.md).
