# Modelo de dados 018

Status: modelo implementado, revisão formal pendente; o desenho original abaixo é complementado pelos ajustes nas [evidências](./validation.md).
Referências: [plano](./plan.md), [contratos](./contracts/README.md), [pesquisa](./research.md), [spec](./spec.md).

## 1. Schemas de fronteira

Usar Zod em entradas de chat, decisão, configuração CORS e saídas consumidas pelo browser. Novos objetos de entrada são strict; respostas existentes preservam campos de métricas sem inferência. Nunca importar módulos de persistência no bundle.

- ChatInput: schema atual + approvalMode opcional literal required; message trim 1..2000 sem NUL; userId trim 1..128 sem NUL; conversationId UUID opcional; strategy existente opcional.
- ApprovalCommand: união discriminada por tool entre open_incident e resolve_incident. args de abertura seguem openIncidentSchema; resolução segue resolveIncidentInputSchema com id UUID proveniente do cadastro e summary normalizado null quando ausente. Validação de existência no serviço/Store.
- DecisionInput: objeto estrito decision approve ou deny, e nenhum argumento mutável.
- Settings: URL absoluta http/https, sem userinfo/query/hash, normalizada com barra final; prefixo de path preservado. Falha de storage não invalida a URL em memória.
- CorsOrigins: array JSON de origens sem paths ou wildcard, sem null, deduplicadas; configuração vazia nega acesso cross-origin, sem interferir em clientes sem Origin.

## 2. ApprovalProposal persistida

| Campo | Tipo/validação | Significado |
| --- | --- | --- |
| id | UUID v4, PK | Identidade única da proposta |
| sourceRequestId | UUID v4, UNIQUE | No máximo uma proposta por turno |
| conversationId | UUID | Correlação com a conversa preparada |
| userId | Schema atual | Identificador operacional, não autorização |
| command | União fechada tool/args; JSON dentro do registro limitado a 64 KiB | Comando canônico imutável; não aceito na decisão |
| capabilityHash | SHA-256 em hexadecimal, 64 caracteres | Digest; token bruto nunca salvo |
| createdAt/expiresAt | UTC ISO; expiresAt > createdAt | TTL proposto 900.000 ms |
| decision | null, approve ou deny | Escolha confirmada |
| decidedAt | UTC ISO ou null | Preenchido exatamente quando decidido |
| execution | not_started, succeeded ou failed | Resultado separado da decisão |
| result | Incidente validado ou null | Resultado comprometido para repetir resposta |
| errorCode | enum sanitizado ou null | Falha de domínio conhecida após aprovação |

CHECKs no SQLite para enums, validade JSON e combinações: sem decisão implica execution not_started/result null/erro null; deny implica not_started e sem resultado; approve implica execution succeeded com result válido ou failed com erro permitido. Timestamp de decisão deve ser anterior ao vencimento e não anterior à criação. Proposta expirada é estado derivado de expiresAt e now enquanto decision null, sem timer que escreva no banco durante GET.

Resumo, alvo e consequências são derivados deterministicamente do comando validado e dados conhecidos; não gerados pelo modelo. Mostrar somente campos que o operador está aprovando, sem token/hash nem SQL. Schema público remove capabilityHash, userId e comando interno; expõe apresentação e correlações necessárias.

Sem FK para requests/conversas de outras conexões: vínculo semântico testado na composição; não existe transação distribuída. Proposta órfã não executada expira. FK local para alvo, quando aplicável, deve preservar comportamento histórico de incidents; validar antes de usar para não quebrar seeds.

## 3. Estados e transições

| Estado público | Condição | Transição permitida |
| --- | --- | --- |
| pending | Sem decisão e now < expiresAt | approve ou deny |
| expired | Sem decisão e now >= expiresAt | Nenhuma; 410 em POST |
| approved | decision approve, resultado final | Mesma decisão repete resultado; oposta 409 |
| denied | decision deny | Mesma decisão repete resultado; oposta 409 |

Aprovar e efeito local ocorrem sem await dentro da transação. execution failed continua decisão approved, sem alegar execução bem-sucedida. Erro de I/O faz rollback e deixa o estado anterior; o cliente faz GET para saber se houve commit. Nenhum estado running é persistido: não há job externo.

Repetir approve após expiração de uma proposta JÁ decidida retorna resultado da decisão original, sem reaplicar TTL; propostas ainda pending expiram no limite exato. Token incorreto não revela existência: consulta e decisão retornam o mesmo 404 sanitizado de ID desconhecido. Falta/má formação de Bearer retorna 401.

## 4. Porta de armazenamento

ApprovalStore.create recebe proposta validada e garante UNIQUE(sourceRequestId).
ApprovalStore.findAuthorized recebe id + digest e retorna projeção interna ou null.
ApprovalStore.decideAndApply recebe id, digest, decision e instante capturado; em uma transação confere registro, estado, prazo e alvo, aplica comando, salva resultado e devolve projeção pública ou erro de domínio.

A porta decideAndApply NÃO recebe callback arbitrário que possa usar outra conexão. Implementação SQLite faz SQL de incidents pela conexão que contém approvals; aprovação em memória reproduz rollback por cópia e commit do estado somente ao final. SqliteOpsStore pode implementar a porta ou fornecer implementação interna sobre sua conexão privada. Service usa a interface e nunca executa SQL.

## 5. RequestSnapshot v2 aditivo

Criar requests_v2/trace_events_v2/request_usage_v2 sem tocar nas tabelas v1. Mesmos campos/unidades/limites da feature 016, com schemaVersion 2. outcome succeeded aceita httpStatus 200 ou 202, kind prepared e errorCode null; failed continua 4xx/5xx e cancelled continua null/código cancelado. Demais invariantes de métricas, redaction, seq e orçamento de payload permanecem.

Novos turnos required usam v2 em TODOS os resultados; turnos legados v1. Índices temporais e usos por request em v2 equivalentes aos existentes. GET localiza uma única versão; ID presente nas duas é corrupção e falha sanitizada, não escolha arbitrária. Não copiar histórico para v2 nem backfill de tokens/custo.

Snapshot da proposta guarda somente eventos sanitizados e métricas do chat, sem token/capabilityHash/command bruto. Campo answer pode estar ocultado como hoje. Status agrega v1+v2 uma vez por request. Sucesso 202 significa solicitação de aprovação entregue, não ação executada; resultados da decisão não reescrevem histórico final.

## 6. Estado no browser

- Settings persistida: version 1, apiBase validada, theme system/light/dark; userId opaco por API normalizada, chave versionada sem usar credenciais.
- Session: generation inteira crescente, apiBase, userId, conversationId opcional, turns; mantida em memória.
- Turn: localId, generation, apiBase, message, requestId/conversationId opcionais, state sending/answered/approval_pending/failed/unknown, answer, traceSource inline/persisted/none, traceState closed/loading/ready/empty/error.
- ApprovalCard: id, capability somente em memória, state pending/submitting/unknown/approved/denied/expired, execution, apresentação e correlações.
- TraceViewEvent: união tipada conhecida + unsupported; origem explícita. Não misturar node/payload/seq do persistido com objeto inline. Conhecido malformado vira erro de contrato; unknown type vira marcador.

Troca de API aborta chamadas, avança generation e reinicia Session; respostas antigas só podem ser descartadas. Reload não restaura propostas, nem tenta recuperá-las por userId. Nenhuma mensagem, trace ou capability vai a localStorage.

## 7. Verificação futura

Testar transições e invariantes Zod/SQLite em paridade, limite exato de TTL, rollback em falha entre alteração e decisão, capacidade incorreta, duas decisões opostas concorrentes, reabertura e idempotência. Validar fixtures de contratos browser contra servidor, snapshots mistos e ausência de token em logs/snapshot. Provas ainda não executadas.


## Implementação autorizada e estado atual

Atualização de 2026-11-05: /speckit.implement autorizou executar o desenho de backend integrado e frontend. Os trechos acima preservam o planejamento e seu histórico; o comportamento entregue e os ajustes efetivos estão nas [evidências](./validation.md). Revisões humanas formais não foram marcadas.

A implementação usa gate isolado por AsyncLocalStorage, ApprovalStore transacional na conexão de operações, snapshots v2 aditivos e CORS com exceção para mesma origem. A UI usa React 19.3.1/Vite 8.3.6. O harness de navegador usa o runner nativo Playwright; testes puros e backend usam node:test. A interface está disponível com os comandos do [README web](../../web/README.md).
