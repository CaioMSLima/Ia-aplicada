# Evidências — Grafo unificado de produção

Data: 2026-11-01.
Referências: [spec](./spec.md), [plano](./plan.md), [tarefas](./tasks.md), [checklist](./checklists/requirements.md), [guia](./quickstart.md).

## Resultado

Atualização após a referência visual: métricas de roteamento acrescentadas e verificadas. Typecheck passou e a suíte completa em Node 22.20.0 teve tests 294, pass 294, fail 0, cancelled 0, skipped 0, todo 0; duração aproximada de 39,5 segundos. Dois testes novos do CLI cobrem pares válidos e rejeição de motivos privados/incoerentes; os testes HTTP e dos três caminhos também verificam igualdade de metrics.route/routeReason com o evento route. Os resultados de 292 abaixo preservam a execução inicial.

- Dez documentos finais relidos e 57 destinos de links locais verificados, sem ausências. Vinte e quatro tarefas técnicas/documentais concluídas; nenhuma revisão humana marcada.

- Node 22.20.0: typecheck da aplicação passou; 292 testes passaram, zero falhas/cancelados/ignorados.
- Exemplos 008, 013 e 014: execução offline e checagem de tipos direcionada passaram.
- npm run typecheck e npm test também passaram no Node 24.16.0 do ambiente antes dos dois últimos testes de robustez (290 testes naquela execução). A execução final completa no Node 22 inclui esses dois testes, totalizando 292.
- Whitespace do escopo da feature passou em git diff --check, excluindo o rascunho já modificado da feature 002.
- Não houve chamadas a modelos reais; SDK real de roteamento foi exercitado com transporte fake e HTTP local nos testes de borda.

Node 22.20.0 foi obtido do [distribuidor oficial](https://nodejs.org/dist/v22.20.0/) e conferido contra SHASUMS256.txt antes da validação final. O binário usado como node.exe foi comparado com a cópia verificada.

## Comandos executados

O shell padrão usa Node 24.16.0. Para a verificação exigida de Node 22, os entrypoints dos scripts foram chamados diretamente com o binário temporário verificado:

~~~powershell
$node22Executable = Join-Path $env:TEMP 'notas-api-node22-22.20.0/node.exe'
& $node22Executable --version
& $node22Executable 'node_modules/typescript/bin/tsc' --noEmit
& $node22Executable --import tsx --test --test-reporter=spec 'src/**/*.test.ts'
~~~

Resultado final: tests 292; pass 292; fail 0; cancelled 0; skipped 0; todo 0. Duração aproximada: 49,4 segundos.

Exemplos:

~~~powershell
& $node22Executable --import tsx 'specs/008-agente-llm-com-ferramentas/example.ts'
& $node22Executable --import tsx 'specs/013-context-builder-orcamentos/example.ts'
& $node22Executable --import tsx 'specs/014-grafo-unificado/example.ts'
& $node22Executable 'node_modules/typescript/bin/tsc' --ignoreConfig --noEmit --strict --module NodeNext --target ES2022 --moduleResolution NodeNext --types node --skipLibCheck --esModuleInterop 'specs/008-agente-llm-com-ferramentas/example.ts' 'specs/013-context-builder-orcamentos/example.ts' 'specs/014-grafo-unificado/example.ts'
~~~

Os três executaram e a checagem direcionada passou. TypeScript 7 exige --ignoreConfig ao fornecer arquivos explícitos; a opção evita ignorar acidentalmente a configuração sem declarar os flags equivalentes.

## Cobertura por critério

| Aceite | Evidência executada |
| --- | --- |
| CA-1 | [Grafo](../../src/graph/production-graph.test.ts): inspeção dos nove nós funcionais e três percursos reais, incluindo planejar e revisar |
| CA-2 | Catálogo/tabela congelados, automático para cada rota e [SDK estruturado](../../src/llm/route-model.test.ts) com JSON Schema capturado |
| CA-3 | Rotas/parsed/campos extras/motivos inválidos, erro arbitrário normalizado, 429 sem retry e [erro HTTP](../../src/http/production-graph-routes.test.ts) sanitizado |
| CA-4 | Overrides dos três caminhos no serviço/HTTP, sem chamar RouteModel e sem contar chamada fictícia |
| CA-5 | Valores null/vazio/desconhecido/tipos incorretos recusados antes de recall e indisponibilidade local 422 |
| CA-6 | Override seguido de seleção automática na mesma conversa, sem escolha persistida |
| CA-7 | Eventos com nó, callIds, route/answer únicos e regressões de summarize pós-commit |
| CA-8 | [Regressões do contexto](../../src/service/context-builder-chat.test.ts), [sumarização](../../src/service/summary-chat.test.ts) e persistência original/final sem decisão no histórico |
| CA-9 | Guardrails nos três caminhos, uma tentativa mutante, lote com IDs duplicados e falha final sem rollback fictício |
| CA-10 | Payload final/JSON Schema medidos, usage ausente null e limite global compartilhado com o roteador |
| CA-11 | Timeout em router/modelo com resposta tardia, propagação de abort ao transporte e regressões HTTP de desconexão/shutdown |
| CA-12 | 292 testes da suíte, typecheck da aplicação e exemplos afetados; modo local permanece sem LLM |

Os três arquivos novos de teste acrescentam 34 casos à base de 258. A cobertura é determinística, sem avaliação de qualidade de um modelo remoto.

## Ocorrências e limites preservados

1. A primeira execução com Node 22 usou o nome temporário notas-api-node-v22.20.0.exe. O aviso de SQLite incorporava esse nome; dois testes legados que filtram o aviso esperavam node. Repetir com o mesmo binário verificado sob o nome padrão node.exe passou em todos os testes. O filtro e os testes legados não foram alterados para mascarar o problema.
2. A checagem global de todos os exemplos por specs/tsconfig.json falhou em [specs/002-persistencia-json-cli/example.ts](../002-persistencia-json-cli/example.ts), já modificado antes desta implementação. O rascunho contém trecho de grafo sem imports/definições (TS2304, entre outros) e whitespace preexistente. A edição foi preservada. Esta falha não pertence ao typecheck da aplicação nem aos exemplos 008/013/014 validados separadamente.
3. Dependências e Node foram baixados durante preparação autorizada; os testes não fazem chamadas externas de modelo. Disponibilidade de JSON Schema em openrouter/free e qualidade das decisões reais não foram avaliadas.
4. Revisões humanas da especificação, planejamento, tarefas e entrega permanecem pendentes.
