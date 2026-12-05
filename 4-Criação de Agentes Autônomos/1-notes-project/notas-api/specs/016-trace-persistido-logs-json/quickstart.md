# Execução e validação 016 — Trace persistido e logs JSON

Status: roteiro de execução da implementação técnica solicitada; evidências efetivamente obtidas em [validation.md](./validation.md). P-1/P-2/R-1 e revisão humana seguem registrados separadamente.

Referências: [spec](./spec.md), [plano](./plan.md), [pesquisa](./research.md), [dados](./data-model.md), [contratos](./contracts/README.md), [tarefas para revisão](./tasks.md).

## 1. Pré-requisitos e comandos já existentes

Executar na raiz que contém [package.json](../../package.json), com Node 22 e node:sqlite. 1-notas-api é o nome do pacote, não uma pasta adicional a criar. Dependências existentes bastam; plano não adiciona biblioteca de log/banco/tracing.

```powershell
node --version
npm run typecheck
npm test
```

Garantir que npm/filhos usem efetivamente Node 22; se o terminal selecionar outro runtime, usar o executável Node 22 explicitamente e registrar isso. Comandos/resultados da 016 constam nas [evidências](./validation.md); resultados anteriores da 015 não os substituem.

## 2. Gate inicial e desenho dos testes

Antes da integração, provar Store/schema em Node 22 com SQL direto e fakes: funções JSON dos CHECKs, enum/type/node/nulabilidade, FK por conexão, transação pai/filhos, rollback, save repetido idêntico e conflito divergente. Não apagar banco incompatível para fazer a prova passar.

Depois, testar cada componente junto da lógica nova e acrescentar a matriz de integração abaixo. IDs/relógios/sinks/Store/LLM são injetáveis; sem provedor externo, credencial ou .env. SQLite :memory: isolado por teste; persistência real usa diretório temporário e reabertura. HTTP apenas loopback.

| Aceite | Cenários obrigatórios futuros |
| --- | --- |
| CA-1 | Sucesso local/LLM com ID igual no JSON/header, Store, trace e logs; campos atuais preservados. ID é gerado antes do body e não de seus dados. |
| CA-2 | GET/PUT em /chat, query proibida, JSON inválido, content type/tamanho/validação: erro correlacionado, trace vazio e metricsStatus not_started sem counters fictícios. Allow/Connection coexistem com header de correlação. Falha do parser antes da rota não é promessa de JSON. |
| CA-3 | Duas requisições intercaladas, mesmo conteúdo/reenvio e header externo: UUIDs distintos, sem mistura de eventos/metrics/IDs técnicos. Testar source de ID determinística em fixtures sem sobrescrever dado confirmado. |
| CA-4 | Métricas completas/parciais/não iniciadas; usage ausente/pendente, estimativa preservada, latência diferente da duração de observação, local sem contador de tool inventado e falha sem modelUsed vencedor. Abort vence finally, inclusive dependência que ignora sinal. |
| CA-5 | Mesmo timestamp, nós repetidos, múltiplos fallbacks e eventos de payload igual mas ocorrências distintas: seq 1..N, sem deduplicação por texto. Leitura/regravação idêntica não duplica; divergência do mesmo ID falha. |
| CA-6 | Ferramenta inicial conclui e seguinte lança antes de retornar delta; observar prefixo. Falha no contexto após commit de resumo; proprietário/shared, proprietário cancelado e callback tardio. Prazo/abort/shutdown drenam finalização antes de fechar Store; callbacks depois de seal não escrevem em conexão fechada. Sem answer final quando append falhar. |
| CA-7 | Injetar falha entre pai e evento, falha em COMMIT/leitura e SQLite ocupado: rollback/erro sanitizado, agregado anterior intacto, nenhum sucesso parcial. Sob P-2, erro de observabilidade 500 com mesmo ID e metadados do resultado original, sem novo negócio. |
| CA-8 | Reabrir banco em arquivo, inicialização repetida, coexistência com tabelas de operações/conversa/memória, fonte externa que não é fechada e schema incompatível sem reset. GET retorna mesmo snapshot/ordem. |
| CA-9 | 200 e trace vazio em erro pré-turno; 400 UUID/query, 404 UUID válida ausente, 405 Allow: GET; consulta não chama modelo/recall/tools e não cria requests. Corrupção de JSON/count/ordem/domínio é 500, não 404. |
| CA-10 | Canários em conteúdo/headers/body/args/cause e campos extras; multiline, token/padrão conhecido, identificador inseguro e texto acima do limite. Logs nunca recebem payload livre. SQLite remove campos proibidos; answer removido por inteiro com flags em vez de truncado. Exercitar ambas as projeções condicionais sem afirmar que Q-1 já foi respondida. |
| CA-11 | Sink fake captura chunks: um objeto parseável + newline por linha, sem cores/prefixos; origem única por evento. write(false) seguido de drain não duplica chunk; callbacks/global summary/GET não reemitem. Validar níveis e metadados por event/type. |
| CA-12 | Mutação/histórico confirmados antes de save falhar: efeito sobrevive, sem replay/rollback fictício. Logger lança/retorna erro/overflow: Store e resposta continuam, sem recursão. Fila/bytes/flush têm limites; stream externo não é destruído. |
| CA-13 | Suíte completa/typecheck em Node 22 após implementação; regressões de três estratégias, override, resiliência, histórico/contexto, resumo compartilhado, aprendizado, local e CLI. Validar exemplos existentes afetados sem corrigir rascunhos alheios. |

Limites também precisam de teste na fronteira: 512 eventos/16 KiB por payload/1 MiB por agregado, answer 8 KiB e expansão por escapes JSON. Excesso do conjunto gera captura inválida sem sucesso truncado; remoção de campo mantém seq/node/type. Logs: 512 linhas/1 MiB e linha de 4 KiB; sink indisponível não é teste de erro do banco.

## 3. Roteiro manual para revisão

Exemplo documental para modo local em um terminal de desenvolvimento; a variável é do processo/sessão, sem arquivo .env:

```powershell
$env:CHAT_MODE = 'local'
npm run dev -- --port 3000
```

Em outro terminal:

```powershell
$chatBody = @{ message = 'liste serviços'; userId = 'u-42' } | ConvertTo-Json
$chatResponse = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:3000/chat' -Method Post -ContentType 'application/json' -Body $chatBody
$chatPayload = $chatResponse.Content | ConvertFrom-Json
$requestId = $chatPayload.requestId
$chatResponse.Headers['X-Request-id']
Invoke-RestMethod -Uri "http://127.0.0.1:3000/requests/$requestId" -Method Get
```

Conferir que header/corpo usam o mesmo ID e GET traz request/trace ordenado, política e status preparado explícitos. Repetir a mesma mensagem é outra tentativa, não recuperação idempotente. Fazer reabertura manual apenas com servidor encerrado corretamente; não provocar mutação real para ensaiar observabilidade.

Operação LLM continua usando configuração/entrada segura já existentes. Não colocar chave em exemplo, log ou arquivo. Logs vão para stderr em JSONL; saída interativa da CLI não é parseada como logger e não cria requests nesta feature.

## 4. Evidências e pendências

Versão efetiva do Node, comandos/resultados, testes novos/regressões e limitações de entrega/sanitização estão nas [evidências](./validation.md). O exemplo offline existente da 014 foi executado; não se adicionou example.ts da 016 porque os contratos e testes cobrem a interface. As entradas manuais acima são documentais, não demonstração executada contra banco real.

Q-1/Q-2, revisão de R-1 da selagem e revisões humanas permanecem pendentes. O comando /speckit.implement autorizou a execução técnica posterior à decomposição. Progresso verificado nas [tarefas](./tasks.md), sem aprovação humana automática. O roteiro manual acima é documental; não foi executado contra banco real/provedor.
