# Validação 016 — Trace persistido e logs JSON

Data: 2026-11-02, horário local. Execução técnica autorizada por /speckit.implement e exemplo de request.save/traceEvents.save/log.info. Revisões humanas e respostas separadas de Q-1/Q-2 permanecem pendentes; P-1/P-2 e R-1 foram usados como premissas operacionais.

Referências: [spec](./spec.md), [plano](./plan.md), [tarefas](./tasks.md), [pesquisa](./research.md), [dados](./data-model.md), [contratos](./contracts/README.md), [guia](./quickstart.md), [checklist](./checklists/requirements.md).

## Resultado e ambiente

Windows PowerShell, Node **v22.20.0**, TypeScript ESM strict, node:test/tsx e dependências existentes. Node 24 é o padrão do terminal; o executável oficial Node 22 foi obtido em diretório temporário e usado explicitamente para os comandos e subprocessos. Nenhuma dependência foi adicionada ou alterada por esta feature.

Resultado final após todos os ajustes: **typecheck passou; 384 testes passaram, zero falhas, cancelamentos, skips ou todo**, no Node 22.20.0 com dois workers. Duração da suíte final: **132,12 segundos**. São 35 testes novos da feature sobre a base anterior de 349; os testes anteriores foram reexecutados e não usados isoladamente como prova da 016.

```powershell
$taskNode22 = Join-Path $env:TEMP 'notas-api-runtime22/node.exe'
$env:PATH = (Join-Path $env:TEMP 'notas-api-runtime22') + ';' + $env:PATH
& $taskNode22 --version
& $taskNode22 'C:/Program Files/nodejs/node_modules/npm/bin/npm-cli.js' run typecheck
& $taskNode22 --import tsx --test --test-concurrency=1 src/integration/application.test.ts
& $taskNode22 --import tsx --test --test-concurrency=2 'src/**/*.test.ts'
& $taskNode22 --import tsx specs/014-grafo-unificado/example.ts
git -c core.safecrlf=false diff --check -- src README.md specs/016-trace-persistido-logs-json
```

O comando de teste corresponde ao entrypoint de npm test, acrescentando a concorrência explícita antes do glob; nenhum teste, assert ou prazo é removido/relaxado. A execução padrão via npm test teve timeouts de testes existentes com subprocessos; uma tentativa de passar concorrência depois do glob não a limitou como esperado. Com a opção antes do glob, a versão anterior ao ajuste final passou em 382 testes com dois workers. Depois de incluir userId e erro assíncrono do logger, 383 de 384 passaram com dois workers e também na execução serial; o cenário existente de porta/entrada foi cancelado por prazo de 15 segundos.

Correção subsequente: [index.ts](../../src/index.ts) passa a carregar a aplicação de chat dinamicamente dentro de startApplication; argumentos CLI inválidos são rejeitados antes de carregar grafo/adaptadores de modelo. O preflight continua antes de abrir os recursos. Os três testes de [startup/CLI](../../src/integration/application.test.ts) passaram após o ajuste (44,87 s no total); o cenário de porta/entrada terminou em 11,03 s dentro do prazo original. A suíte completa posterior passou nos 384 testes e verifica todas as mudanças. Essas tentativas são histórico, não substituem o resultado final registrado acima.

O exemplo offline existente da 014 passou com grafo/ferramentas reais e modelo fake: plano, ferramenta e resposta, 3 chamadas, 30 promptTokens e um único answer. A 015 não possui example.ts; nenhum exemplo novo da 016 é necessário além dos contratos e testes executáveis. Rascunho preexistente da 002 não foi alterado nem incorporado à validação desta feature.

## Evidências por aceite

| Critério | Evidência executável |
| --- | --- |
| CA-1 | [HTTP](../../src/http/request-routes.test.ts): mesmo requestId em JSON/header/Store/logs, local/LLM, métricas preservadas, userId validado somente em SQLite/GET. |
| CA-2 | HTTP: método/query, JSON inválido, tipo/tamanho e entrada com requestId extra produzem erro correlacionado, trace vazio e métricas não iniciadas. Allow preservado. |
| CA-3 | HTTP: requisições concorrentes, reenvios e header externo mantêm IDs distintos e eventos isolados. [Ledger](../../src/service/request-observation.test.ts): selagem única, callbacks tardios ignorados. |
| CA-4 | Ledger: abort enquanto modelo ignora signal registra uma chamada e promptTokens/modelUsed desconhecidos. [Métricas](../../src/context/tokens.ts) sinalizam uso pendente antes do await; relógio/latência congelados. |
| CA-5 | Ledger/HTTP: mesmo timestamp e eventos iguais preservam sequência; [Stores](../../src/store/request-store.test.ts): gravação idêntica não duplica, divergência falha sem sobrescrita, leitura ordenada. |
| CA-6 | HTTP: primeira ferramenta observada antes de limite seguinte, sem answer em append falho, shutdown com modelo pendente. Ledger: commit de resumo seguido de falha no contexto, proprietário cancelado/shared sem evento artificial e resposta tardia sem reabrir snapshot. |
| CA-7 | Stores: SQL JSON/CHECK/FK no Node 22, trigger de falha no filho, falha de commit diferido, rollback, ocupado e corrupção. HTTP: falha de save depois de histórico confirmado prepara 500 com mesmo ID, sem repetir estratégia nem salvar recursivamente. |
| CA-8 | Stores/HTTP: reabertura em arquivo mantém agregado e ordem; tabelas alheias preservadas, inicialização idempotente, schema incompatível recusado sem reset, conexão externa não fechada pelo Store. |
| CA-9 | HTTP: GET 200 com snapshot/trace vazio, 400 ID/query, 404 ausente, 405/Allow e 500 para erro de leitura. Consulta não gera registros/logs de trace nem chama chat. |
| CA-10 | [Projeções](../../src/domain/request-observation.test.ts): whitelist, extras/canários, reason livre, ID inseguro, padrões conhecidos, UTF-8/escapes e remoção inteira. Ledger: metadata_only, modelUsed/userId inseguros removidos e ausência de userId nos logs. |
| CA-11 | [Logger](../../src/obs/logger.test.ts): JSONL parseável, um objeto/newline por write, sem conteúdo da resposta; write(false)/drain sem replay. HTTP: uma ocorrência de fallback físico e nenhum replay por GET. |
| CA-12 | Logger: fila cheia, flush expirado, sink com erro síncrono/assíncrono, fechamento durante erro sem recursão/replay. HTTP: falha do logger não altera persistência/resposta e falha de persistência não repete negócio. |
| CA-13 | Suíte completa e typecheck conforme resultado final; regressões existentes de grafo, três estratégias/override, resiliência, histórico/contexto, resumo, aprendizado, local, CLI e exemplo offline. |

Limites de 512/513 eventos e excesso de agregado são exercitados pelo ledger; 8 KiB UTF-8 de answer e 16 KiB após escapes são cobertos pela projeção. O Store valida count/seq/version/política e agregado ≤1 MiB, com prepared statements e CHECKs derivados de schemas estáticos. Logger limita fila/bytes/linha e flush, sem tornar preemptível um sink que bloqueie dentro de write.

## Escopo e limites reais

- RequestStore.saveFinal confirma pai e eventos numa transação independente de histórico/operações. Sucesso de ferramenta/append já confirmado não é revertido por falha de observação.
- O nó resposta valida candidata; ConversationChat confirma append e emite answer; HTTP sela e persiste inclusive erro/cancelamento. Não se grava observação somente no caminho de sucesso nem se percorre resultado para reemitir eventos.
- userId foi acrescentado conforme o exemplo do usuário, a partir da entrada validada/projetada. É identidade declarada, não autenticação, e nunca é campo do logger.
- P-1 permite answer público sanitizado no SQLite; logs são somente metadados. Detecção de padrões conhecidos não garante remoção universal de segredo/PII. P-2 prepara 500 quando captura/gravação falha; GET pode não ter registro desse atendimento.
- R-1: status persistido é preparado, sem comprovar entrega. Cancelamento antes da selagem guarda prefixo; após commit não reabre snapshot. Queda abrupta antes do commit pode não deixar registro.
- Recursos próprios são fechados depois do drain de finalizações; injetados externamente permanecem sob seu proprietário. CLI/GET não criam requests. Não houve execução manual contra banco real/provedor, leitura de .env, commit ou aprovação humana automática.
