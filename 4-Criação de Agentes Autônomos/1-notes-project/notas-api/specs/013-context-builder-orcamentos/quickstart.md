# Guia de execução e validação — ContextBuilder

Status: implementado e validado em Node 22.20.0. Ver [evidências](./validation.md).
Referências: [plano](./plan.md), [contratos](./contracts/README.md), [tarefas](./tasks.md), [checklist](./checklists/requirements.md).

## 1. Ambiente

Usar Node.js 22 e dependências existentes. O [package.json](../../package.json) está na raiz deste workspace, apesar da referência histórica a 1-notas-api/ nas instruções. Executar os comandos nessa raiz. Não criar outro package.json, ler .env ou baixar novo modelo para validar o builder.

Padrões: resumo 200, histórico 1200 e memórias 300 tokens estimados por chamada. Zero omite a seção; sistema/atual permanecem completos. Os valores incluem wrappers/JSON. Não garantem que o total caiba em qualquer provedor.

## 2. CLI no PowerShell

Em uma sessão de teste, antes de iniciar o processo:

~~~powershell
$env:CHAT_MODE = "local"
$env:CONTEXT_BUDGET_SUMMARY = "80"
$env:CONTEXT_BUDGET_HISTORY = "160"
$env:CONTEXT_BUDGET_MEMORIES = "90"
npm run chat
~~~

Escolher um userId de teste, por exemplo caio-contexto-teste-013. Manter a conversa para acumular histórico. O CLI deve exibir contextPruning e contagens selecionadas. No local, promptTokens e contextBreakdown continuam zerados: preparação não é envio ao modelo. Modo local não demonstra recuperação semântica de fatos.

Variáveis definidas assim pertencem ao terminal/processos filhos. Remover apenas as três de teste ao terminar:

~~~powershell
Remove-Item Env:CONTEXT_BUDGET_SUMMARY -ErrorAction SilentlyContinue
Remove-Item Env:CONTEXT_BUDGET_HISTORY -ErrorAction SilentlyContinue
Remove-Item Env:CONTEXT_BUDGET_MEMORIES -ErrorAction SilentlyContinue
~~~

Não é necessário fazer chamadas reais para validar a feature: testes usam modelo/embedder fake e Store :memory:. O CLI normal pode usar os recursos configurados da aplicação; sua execução manual não substitui isolamento dos testes.

## 3. Validação automática

Na raiz do workspace, com Node 22:

~~~powershell
npm run typecheck
npm test
~~~

O typecheck e os 258 testes passaram na implementação. Não foram executados durante a fase anterior de planejamento. Para rodar só a demonstração pura, sem banco, modelo ou rede:

~~~powershell
node --import tsx specs/013-context-builder-orcamentos/example.ts
~~~

O [exemplo](./example.ts) imprime os custos estimados e cortes: uma linha de resumo, duas mensagens antigas e uma memória removidas. Sistema e atual permanecem completos.

Cenários essenciais:
1. Defaults e overrides parciais; ambiente explícito não herda campos globais. Vazio, espaços, negativo, decimal, expoente, NaN, Infinity e inteiro inseguro falham antes de recursos/geração.
2. Tetos baixos removem histórico pelo início, memórias pelo menor score e resumo pelo fim. Igualdade de custo cabe.
3. Zero e wrapper grande omitem seção inteira. Não sobram mensagens vazias; sistema/atual intactos.
4. Resumo LF/CRLF/CR com emoji e linhas vazias preserva prefixo original; não há corte de caracteres ou fatos.
5. Fake recebe duas chamadas com mesma base limitada e assistant/tool completos. Custos acumulam; cortes não duplicam.
6. Local/fake/LLM recebem seleção comum; refletor/sumarizador/autorizações usam suas entradas originais.
7. Banco :memory: antes/depois demonstra que a poda não altera mensagens, memórias, resumo, revision ou cursor.

Medir os limites pelo JSON efetivo das mensagens capturadas no cliente fake; não validar apenas as contagens devolvidas pelo componente sob teste.

## 4. Interpretação das métricas

- historyMessages/recalledMemories: itens selecionados disponíveis à estratégia.
- contextPruning: candidatos removidos uma vez na preparação do turno.
- contextBreakdown: estimativa do que foi efetivamente enviado, acumulada por turno.
- promptTokens: usage informado pelo provedor, ou null quando desconhecido.
- summaryCalls/summaryPromptTokens/summaryStatus: manutenção da sumarização, conservada separadamente.

Duas chamadas podem somar history acima de 1200 sem violar teto por chamada. Ferramentas, sistema e atual não são limitados por esta feature.

## 5. Revisão

Conferir [checklist](./checklists/requirements.md) e [evidências](./validation.md). Tarefas foram definidas e executadas pelo pedido explícito /speckit.implement. Revisões humanas permanecem pendentes; execução de testes não registra aprovação humana.
