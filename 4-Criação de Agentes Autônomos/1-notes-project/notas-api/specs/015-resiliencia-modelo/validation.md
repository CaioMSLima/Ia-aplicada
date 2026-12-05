# Validação 015 — Resiliência de modelo

Data: 2026-11-01. Implementação autorizada por /speckit.implement, sob P-1 (roteador + três estratégias). Revisões humanas e confirmação separada de Q-1 permanecem pendentes.

Referências: [spec](./spec.md), [plano](./plan.md), [tarefas](./tasks.md), [pesquisa](./research.md), [dados](./data-model.md), [contratos](./contracts/README.md), [quickstart](./quickstart.md), [checklist](./checklists/requirements.md).

## Ambiente e comandos executados

Windows PowerShell, Node **v22.20.0**, TypeScript ESM strict e dependências fixadas existentes. O terminal possui Node 24 por padrão; os checks abaixo usaram explicitamente o Node 22 já disponível em TEMP. Nenhuma dependência foi adicionada/atualizada pela feature 015.

```powershell
$node22Executable = Join-Path $env:TEMP 'notas-api-node22-22.20.0/node.exe'
& $node22Executable --version
& $node22Executable node_modules/typescript/bin/tsc --noEmit
& $node22Executable --import tsx --test --test-reporter=spec 'src/**/*.test.ts'
```

Resultados finais: **typecheck passou; 349 testes passaram, zero falhas, cancelamentos, skips ou todo**. Suíte final: 47,58 segundos. Uso direto equivale aos entrypoints de npm run typecheck/npm test do manifesto, garantindo a versão efetiva do runtime.

## Evidências por aceite

| Aceite | Evidência executada |
| --- | --- |
| CA-1 | [Configuração](../../src/llm/config.test.ts): ausência/trim/distinção/vazio/tipos, erro antes de abrir recursos em startup/composição, ambiente local sem ler campos LLM; [HTTP local](../../src/http/model-resilience-routes.test.ts) publica null. |
| CA-2 | [Extensão pública](../../src/llm/turn-retry.test.ts) e [fábrica](../../src/llm/model.test.ts): sucesso inicial, único retry de 500 ms, no máximo duas primárias, reserva sem retry, ausência de evento quando primário recupera. |
| CA-3 | Fábrica inspeciona body.model/payloads e comprova mesmo snapshot; [grafo](../../src/graph/model-resilience.test.ts) verifica node/ID/ordem nos seis passos e evento único antes da saída correspondente. |
| CA-4 | Fábrica/SDK real sobre fetch fake rejeitam Zod/schema/parsed inválido, final vazio, plano >4.000, tools na revisão e erro embutido em HTTP 200. Regressões do grafo preservam rejeição de lotes/IDs e de ferramentas escondidas. |
| CA-5 | Fábrica valida model e usage independentemente; grafo cobre primário/reserva final, reserva só no roteador/plano/draft e substituição na revisão; [métrica/CLI](../../src/domain/model-resilience.test.ts) valida projeção. |
| CA-6 | [HTTP](../../src/http/model-resilience-routes.test.ts): 503 com/sem reserva, diagnóstico somente fallback, sem answer/metrics ou append; grafo verifica reserva falhando após mutação e formatação CLI sanitizada. |
| CA-7 | Fábrica soma envios/estimativas/usage de sucesso e saída inválida, inclusive HTTP erro quando há usage; envio sem usage torna total null. Nenhuma cobrança de tentativa negada. Integração mantém custos/pruning/auxiliares separados. |
| CA-8 | Fábrica/extensão/grafo: limite antes de retry/reserva, reserva negada sem evento, cancelamento e prazo na espera, timer/listener liberados e sem envio posterior. HTTP preserva 422 e 504 após troca, mantendo diagnóstico; 401 posterior permanece 502. |
| CA-9 | Grafo executa mutação fake uma vez, continua com observação na reserva e preserva efeito quando o final falha, sem append/rollback fictício. Regressões existentes cobrem autorização e IDs anteriores. |
| CA-10 | Turnos intercalados no grafo/fábrica mantêm modelos, IDs, uso, eventos e orçamento próprios; nova inferência volta ao primário. |
| CA-11 | Suíte completa e typecheck em Node 22; teste conjunto de cliente auxiliar com fallback prova resumo/aprendizado sem herdar retry. Documentos sincronizados e revisões humanas desmarcadas. |

V-1: prova executável confirmou a extensão tipada de RunnableRetry com withFallbacks real, sem imports privados ou espera padrão sobreposta. V-2: fontes oficiais consultadas por Context7 e fixtures confirmam status numéricos e campos model/usage; nenhum código específico de capacidade/modelo foi inventado. 400/404 desconhecidos seguem terminais; motivos específicos ficam reservados no schema.

## Histórico de validação e limites

- A prova inicial teve duas falhas de inferência de tipo never nos testes; anotação genérica explícita corrigiu a tipagem, preservando a API pública.
- O SDK lançou $ZodError antes de devolver parsed na fixture de rota inválida. A classificação passou a reconhecer exceções de parser/Zod somente depois de resposta recebida; teste comprova reserva sem downgrade de schema.
- A primeira suíte completa passou 344/345 testes: a comparação exata antiga de métricas locais não incluía o novo modelUsed null. A asserção foi atualizada para o contrato novo e a suíte final passou 349/349, com os cenários adicionais de auxiliares/prazo/plano/revisão.
- Testes usam fakes, :memory: e loopback HTTP. Não houve chamada ao OpenRouter real, certificação de capacidade/qualidade/preço de modelo, leitura de .env ou ferramenta mutante real.
- Sem example.ts novo: a API executável é exercitada pelos testes. A verificação global de rascunhos de exemplos não foi usada como evidência nem corrigida: a feature 002 já contém um example.ts incompleto e whitespace preexistente. Nenhuma alteração foi feita nele nesta implementação.
- A árvore já continha alterações da feature 014 e do usuário; elas foram preservadas. Verificação de whitespace global também apontou somente o rascunho preexistente da 002, que está fora do escopo. Não criar commit/branch/deploy ou modificar aprovação humana como efeito da validação.
