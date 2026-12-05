# Modelo de dados — Agente com LLM e ferramentas

Status: implementado sem migração de banco. Referências: [spec](./spec.md), [plano](./plan.md), [contratos](./contracts/README.md), [pesquisa](./research.md).

## Persistência

Nenhuma tabela nova ou migração. conversations/messages e operações permanecem conforme feature 007. Persistir somente user atual e answer final no append atômico. Trace, system prompt, tool calls e resultados intermediários vivem em memória durante o turno.

## Configuração

ChatConfig é união local ou llm com apiKey/model não vazios. É informação interna, nunca parte do retorno, trace ou histórico. Injeção de estratégia tem precedência e dispensa resolução do ambiente. Não usar env inteiro em schemas/logs.

ExecutionLimits: maxLlmCalls 10, maxToolCalls 20, timeoutMs 180000, maxCallsPerResponse 20. Todos inteiros positivos; testes podem reduzir. Não aceitar estes campos no corpo HTTP.

## Mensagens normalizadas

- system: conteúdo textual fixo de instruções operacionais.
- user/assistant do histórico: role/content preservados, no máximo 12 registros anteriores.
- assistant intermediário: content string/null e tool_calls com id, type function, function.name e arguments string.
- tool: tool_call_id e content JSON serializado da observação.
- user atual: uma ocorrência, depois do histórico e antes das rodadas internas.

IDs de chamada são strings opacas, não UUIDs de conversa. Exigir unicidade por turno. Argumentos permanecem string até o executor tentar JSON.parse; falha de parse gera observação INVALID_TOOL_ARGUMENTS. Estruturas que nem identificam uma chamada válida são erro de resposta do provedor.

Resposta final: finish_reason stop, sem chamadas e conteúdo não vazio. Resposta com tool_calls deve usar finish_reason correspondente; conteúdo não vazio ao lado de chamadas não é resposta final. finish_reason length/content_filter ou desconhecido e JSON inválido geram ProviderError.

## Registry e autorização

ToolDefinition: type function; function.name, description, parameters JSON Schema derivado. Guardar vínculo local com schema e execute existentes por nome; não aceitar URL, função ou SQL arbitrários do modelo.

MutationAuthorization é união none, open(serviceId, severity) ou resolve(incidentId, summary?). Derivada somente de message atual por política pura. Não incluir chave ou fatos do histórico. Um campo consumed por turno limita execução mutante a uma tentativa efetiva. Comparar argumentos parseados com autorização antes de executar.

## Observação interna e trace público

ToolObservation: resultado serializável de sucesso ou { error: { code, message } } controlado. Transporte envia conteúdo ao modelo, mas não stack/SQL/cabeçalhos.

Trace público:
- action: callId e tool (sem argumentos brutos).
- observation: callId, tool, status success/rejected/error, code opcional e descrição controlada sem payload bruto.
- answer: texto final, já público em answer.

data contém resultado da última ferramenta que retornou com sucesso, inclusive null ou observação textual da ferramenta de status. Se nenhuma retornou com sucesso, action/data null. Um erro esperado posteriormente não apaga o último sucesso; trace distingue a sequência. As mensagens de indisponibilidade da tool de status são retorno normal da ferramenta, sem afirmar disponibilidade real.

## Métricas e estado do turno

llmCalls incrementa antes de cada tentativa efetiva do cliente; toolCalls antes de cada execute, incluindo falhas de domínio. Não incrementar toolCalls para nome/schema/política rejeitados. latencyMs é duração medida monotonicamente do loop. historyMessages pertence a ConversationChat.

Estados: running → awaiting-model → executing-tools → awaiting-model, até completed ou failed/aborted. Após terminal, nenhuma nova execução e nenhuma gravação de par. Não há resumo ou memória semântica adicional.

## Cancelamento

AbortController é por turno, associado a deadline e sinal opcional externo. Propagar para cliente e tool assíncrona. Limpar timer/listeners em finally. Conferir abort/deadline antes de cada efeito e depois de cada await, inclusive antes do append. Operações SQLite síncronas já confirmadas não são revertidas por cancelamento.
