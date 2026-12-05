# Notas API

Projeto de estudo e prototipagem para gerenciamento de tarefas, operações e integração com MCP/SQLite em Node.js + TypeScript.

O repositório reúne três fluxos principais:

- CLI de tarefas com persistência em arquivo JSON
- API HTTP local para tarefas em memória
- Operações de monitoramento e incidentes com SQLite e servidor MCP

## Visão geral

Este projeto foi pensado para demonstrar uma arquitetura simples e modular, com separação clara entre:

- domínio
- serviço
- armazenamento
- interface HTTP/CLI
- integrações externas e MCP

A estrutura foi organizada para facilitar testes e evolução incremental, mantendo a lógica de negócio isolada da camada de I/O.

## Requisitos

- Node.js 22+
- npm

Verifique a versão:

```sh
node --version
npm --version
```

## Instalação

```sh
npm install
```

## Scripts disponíveis

```sh
npm run dev
npm run cli
npm run ops
npm run bench:ops
npm run mcp
npm test
npm run typecheck
```

Descrição rápida:

- `npm run dev`: inicia a API HTTP local
- `npm run cli`: executa a CLI de tarefas
- `npm run ops`: ferramenta CLI para serviços, alertas e incidentes
- `npm run bench:ops`: benchmark dos fluxos de operações
- `npm run mcp`: inicia o servidor MCP
- `npm test`: executa a suíte de testes
- `npm run typecheck`: valida o TypeScript

## 1) CLI de tarefas

A CLI trabalha sem servidor e persiste as tarefas em JSON no disco. Ela cria, lista, conclui e remove tarefas em um arquivo local, geralmente em `data/cli-tasks.json`.

### Exemplos

```sh
npm run cli -- create --title "Comprar pão"
npm run cli -- list
npm run cli -- list --filter open
npm run cli -- list --filter done
npm run cli -- complete <id>
npm run cli -- remove <id>
```

Substitua `<id>` pelo UUID retornado na criação.

### Arquivo de dados

O arquivo padrão é salvo em `data/cli-tasks.json` dentro do projeto. Você também pode usar um caminho customizado:

```sh
npm run cli -- list --data-file "C:/minhas-tarefas/tasks.json"
```

Caminhos relativos são resolvidos em relação ao diretório de execução. Use sempre o mesmo arquivo para uma mesma coleção de dados.

### Observações

- A CLI grava JSON em `stdout` em caso de sucesso
- Erros são emitidos em `stderr`
- Códigos de saída: `0` sucesso, `2` argumentos inválidos, `1` erro de domínio ou armazenamento
- A CLI não compartilha dados com a API
- A opção antiga `--base-url` foi removida em favor de `--data-file`

## 2) API HTTP

A API é iniciada com:

```sh
npm run dev
```

A aplicação escuta em `http://127.0.0.1:3000` por padrão. Para outra porta:

```sh
npm run dev -- --port 4000
```

### Endpoints principais

| Método | Rota | Descrição |
| --- | --- | --- |
| `POST` | `/tasks` | Cria uma tarefa |
| `GET` | `/tasks?filter=all` | Lista tarefas |
| `PATCH` | `/tasks/<id>/complete` | Marca como concluída |
| `DELETE` | `/tasks/<id>` | Remove a tarefa |

### Exemplo com PowerShell

```powershell
$baseUrl = 'http://127.0.0.1:3000'
$task = Invoke-RestMethod -Method Post -Uri "$baseUrl/tasks" -ContentType 'application/json' -Body '{"title":"Comprar pão"}'
Invoke-RestMethod -Uri "$baseUrl/tasks?filter=open"
Invoke-RestMethod -Method Patch -Uri "$baseUrl/tasks/$($task.id)/complete"
Invoke-RestMethod -Method Delete -Uri "$baseUrl/tasks/$($task.id)"
```

### Regras da tarefa

- `id`: UUID
- `title`: obrigatório
- `status`: `open` ou `done`
- filtros aceitos: `all`, `open`, `done`
- a API mantém os dados em memória e os perde ao reiniciar o processo

## 3) Operações e SQLite

Além das tarefas, o projeto inclui um módulo de operações para monitoramento, alertas e incidentes, persistindo em SQLite.

### Comandos úteis

```sh
npm run ops -- list_services
npm run ops -- list_alerts
npm run ops -- list_incidents
npm run bench:ops
```

O banco pode ser configurado via variável de ambiente `OPSPILOT_DB` ou usa o valor padrão em `./data/opspilot.db`.

### Chat local via HTTP

A API também expõe um endpoint de chat local para interpretar incidentes e operações:

```json
{
  "userId": "caio",
  "message": "o p99 do checkout passou de 2 segundos, abra um incidente medium"
}
```

A resposta contém `answer` e o incidente gerado.

## 4) Servidor MCP

O projeto também expõe um servidor MCP para ferramentas como:

- `list_alerts`
- `open_incident`
- `resolve_incident`

Inicie com:

```sh
npm run --silent mcp
```

A configuração local para uso com Codex está em [.codex/config.toml](./.codex/config.toml).

## Estrutura do projeto

```text
.
├── .codex/
├── data/
├── specs/
├── src/
│   ├── cli.ts
│   ├── index.ts
│   ├── ops-cli.ts
│   ├── ops-bench.ts
│   ├── mcp/
│   ├── http/
│   ├── service/
│   ├── store/
│   └── domain/
├── README.md
├── package.json
├── tsconfig.json
└── AGENTS.md
```

Pontos importantes:

- `src/domain`: modelos e validações puras
- `src/service`: regras de negócio
- `src/store`: persistência e armazenamento
- `src/http`: camada HTTP
- `src/cli.ts`: CLI de tarefas
- `src/mcp`: servidor MCP
- `specs/`: documentação, planos e contratos de cada feature

## Validação

Antes de enviar alterações, valide o projeto com:

```sh
npm run typecheck
npm test
```

## Observações importantes

- A CLI e a API usam coleções diferentes
- As tarefas HTTP são efêmeras em memória; a CLI persiste tarefas em JSON e o chat persiste conversas em SQLite
- O SQLite é usado para dados de operação, alertas, incidentes e conversas do chat
- Não há carregamento de `.env` neste projeto
- O diretório `data/` deve ser tratado como armazenamento local do ambiente

## Documentação detalhada

Consulte os artefatos em [specs/](./specs/) para informações mais aprofundadas sobre cada feature, incluindo:

- especificações
- planos
- contratos
- examples
- quickstarts

## Licença

Este projeto foi criado para fins de estudo e experimentação dentro do ambiente de desenvolvimento local.

## Trace persistido e logs JSON

Cada atendimento de `/chat`, incluindo erros de validação, recebe um `requestId` gerado pelo servidor no JSON e no header `X-Request-id`. O ID enviado pelo cliente não é adotado; reenviar a mensagem cria outra tentativa.

`GET /requests/:id` consulta `{ request, trace }`, com userId validado quando conhecido, métricas e eventos em ordem de `seq`, no mesmo arquivo SQLite de `OPSPILOT_DB`. A gravação de `requests` e `trace_events` é atômica. A consulta aceita somente UUID v4 canônica, sem query; retorna 400 para entrada inválida, 404 quando não existe snapshot e 405 com `Allow: GET` para outro método. Não executa modelo ou ferramentas.

O [logger](./src/obs/logger.ts) escreve JSONL em stderr com metadados de início, eventos e finalização. Não inclui mensagem, resposta, payload, argumentos, resultado de ferramenta, userId ou causa de erro. O SQLite usa projeção própria: permite o conteúdo público de answer dentro dos limites, removendo por inteiro campos com padrões conhecidos de segredo ou tamanho excessivo. Essa sanitização não garante ausência universal de informação sensível; a política continua sujeita à revisão humana registrada na feature.

O snapshot é confirmado antes da resposta. Se captura/persistência falhar, o resultado preparado é 500 (`REQUEST_OBSERVATION_ERROR`/`REQUEST_STORAGE_ERROR`) com o mesmo ID; efeitos de ferramenta e histórico já confirmados continuam válidos e não são repetidos. Falha apenas do logger não muda a resposta. `httpStatusKind: prepared` descreve o status preparado, sem comprovar entrega ao cliente. Cancelamento observado antes da selagem conserva o prefixo conhecido; queda abrupta antes do commit pode deixar a consulta sem registro.

CLI e consultas não geram registros de requests. Exemplos e limites estão nos [contratos](./specs/016-trace-persistido-logs-json/contracts/README.md), [guia](./specs/016-trace-persistido-logs-json/quickstart.md) e [tarefas](./specs/016-trace-persistido-logs-json/tasks.md).

## Conversa persistente no chat

POST /chat aceita { userId, message, conversationId?, strategy? }. strategy pode ser react, planExecute ou reflect no modo LLM; sem ele, o grafo escolhe automaticamente. O modo local permanece determinístico e recusa seleção explícita indisponível com 422. userId é obrigatório desde a feature 009. Sem ID cria uma conversa; para continuar, reutilize conversationId da resposta. O resultado mantém answer/action/data/mode e inclui metrics.historyMessages (0 no primeiro turno, 2 no seguinte, máximo 8). Outras métricas da estratégia são preservadas.

Até 8 mensagens anteriores são candidatas à preparação comum por [ContextBuilder](./src/context/context-builder.ts). O serviço entrega contexto preparado à estratégia, com sistema + resumo anterior + histórico selecionado + fatos recuperados em bloco separado + mensagem atual. Os tetos podem reduzir os candidatos enviados. O adaptador local continua executando comandos explícitos somente da mensagem atual. O modo local não consulta LLM. A integração OpenRouter pode ser ativada conforme a configuração abaixo.

Mensagens são armazenadas em conversations/messages no mesmo arquivo definido por OPSPILOT_DB (padrão ./data/opspilot.db). Usuário e assistente são gravados atomicamente após sucesso da estratégia. Em :memory: o histórico existe apenas enquanto a aplicação estiver aberta. UUID inválido retorna 400; conversa inexistente retorna 404. A atomicidade das mensagens não desfaz efeitos de ferramentas já executadas.

Veja o [guia da feature 007](./specs/007-conversa-persistente/quickstart.md) e os [contratos](./specs/007-conversa-persistente/contracts/README.md).


## Modo LLM com OpenRouter

A feature 008 conecta o histórico e as sete ferramentas operacionais ao modelo, com fetch nativo e sem dependências novas. O modo padrão continua local.

Ao executar `npm run dev`, o servidor inicia em modo LLM por padrão. Se `OPENROUTER_API_KEY` não estiver disponível, solicita a chave de forma oculta antes de abrir a porta. O modelo padrão de teste é `openrouter/free`, que seleciona um modelo gratuito compatível com os parâmetros pedidos. O projeto não lê `.env` nem persiste a chave.

Para conversar diretamente no terminal sem montar chamadas HTTP nem iniciar o servidor, execute `npm run chat`. Informe a chave e o identificador uma vez; depois apenas escreva. Use `/nova` para uma conversa nova preservando memórias e `/sair` para encerrar.

Para evitar a pergunta em ambientes automatizados, injete `OPENROUTER_API_KEY`; `OPENROUTER_MODEL` é opcional:

~~~powershell
$secret = Read-Host "Chave OpenRouter" -AsSecureString
$env:OPENROUTER_API_KEY = [System.Net.NetworkCredential]::new("", $secret).Password
$secret.Dispose()
$env:OPENROUTER_MODEL = "openrouter/free"
$env:OPSPILOT_DB = ":memory:"
npm run dev
~~~

Essas variáveis ficam no terminal atual. A chamada ao modelo envia a janela de histórico ao provedor. O roteador gratuito possui disponibilidade e limites próprios. Para iniciar explicitamente sem LLM e sem pedir chave, defina `CHAT_MODE=local` antes de executar `npm run dev`.

No modo llm, respostas incluem mode, trace de chamadas/observações e métricas llmCalls/toolCalls/latencyMs/historyMessages/recalledMemories. O limite é 10 chamadas de modelo, 20 execuções de ferramenta e 180 segundos por turno. Erros upstream retornam 502, timeout 504 e limite de execução 422.

A política de escrita aceita comandos explícitos conservadores: “abra um incidente medium do checkout” ou “resolva o incidente <UUID> resumo: Recuperado”. Também aceita “me chame de Caio e abra um incidente medium do checkout”. Pedidos negados, condicionais, citados ou ambíguos não autorizam mutações; nomes de serviços vêm do cadastro atual. No máximo uma tentativa mutante é executada por turno. Isso não impede consultas em linguagem natural.

Histórico não reexecuta comandos antigos. A atomicidade do par de mensagens não desfaz um incidente já criado caso a geração final falhe; não repita automaticamente o turno inteiro. Memória semântica, reflexão e Plan-and-Execute continuam fora desta feature.

Veja [contratos](./specs/008-agente-llm-com-ferramentas/contracts/README.md) e [guia](./specs/008-agente-llm-com-ferramentas/quickstart.md). Os testes usam cliente/fetch fake; não comprovam qualidade de um modelo real.

## Memória semântica por usuário

A feature 009 usa embeddings locais de 384 dimensões com @huggingface/transformers 4.3.2 e Xenova/all-MiniLM-L6-v2. A revisão dos pesos é fixa; pooling mean e normalize true. Não precisa de chave de API para embeddings. O modelo é carregado somente no primeiro uso necessário.

Com Node 22, prepare o cache uma vez e execute a checagem offline:

~~~sh
npm run memory:prepare
npm run memory:check
~~~

MEMORY_MODEL_CACHE configura o diretório absoluto de cache (padrão data/model-cache). MEMORY_MODEL_OFFLINE=1 impede download no uso normal; cache ausente gera erro. O preparo explícito permite download dos pesos públicos. O cache é ignorado pelo Git.

[SqliteMemoryStore](./src/memory-store.ts) oferece remember(userId, fact), recall(userId, query) e forget(userId, id). remember evita duplicatas com produto escalar > 0.92; recall filtra >= 0.3 e devolve até três fatos. Os vetores unitários são armazenados como BLOB Float32 little-endian de 1536 bytes em memories, no banco OPSPILOT_DB. Metadados impedem comparar vetores de configurações diferentes.

O chat em modo LLM consulta recall e aprende assincronamente fatos duráveis explicitamente declarados, sem endpoint ou comando de memória. Pedidos pontuais, segredos e pedidos de esquecimento não são aprendidos. A resposta do chat não aguarda a gravação, portanto a consistência é eventual. O modo local continua sem aprendizado automático. A Store e `app.memories` permanecem disponíveis programaticamente.

Cada usuário mantém no máximo 10 memórias. Quando uma 11ª preferência válida surge, o refletor tenta consolidá-la com pelo menos duas memórias relacionadas; o resumo é salvo atomicamente e somente então as fontes antigas são excluídas. Se não houver consolidação segura, as 10 existentes são preservadas e a nova candidata não é gravada.

~~~json
{ "userId": "caio", "message": "Qual é minha preferência?", "conversationId": "<opcional>" }
~~~

Envie conversationId somente quando tiver um UUID retornado antes; omita-o para uma conversa nova. metrics.recalledMemories conta fatos disponíveis (0–3), separado de historyMessages. O modo LLM recebe os fatos como dados; o modo local continua interpretando somente o comando atual. O prazo total de 180 segundos inclui recall e geração.

userId é informado pelo cliente e não é autenticação. Esta feature não protege a propriedade de conversas legadas. forget impede recalls futuros, mas não apaga menções no histórico. Embeddings são locais; fatos recuperados entram no prompt enviado ao provedor externo quando o chat está no modo LLM. O modelo escolhido tem limitações linguísticas, especialmente fora do inglês; não há garantia para toda paráfrase.

O teste semântico real offline encontrou “I enjoy jogging.” para “Running makes me happy.” sem tokens em comum, com score 0.6627464558285222 em Node 22.20.0. Esse teste é distinto dos testes rápidos com vetores fake.

## Aliases de severidade no chat

As mensagens de abertura aceitam low → low, high → medium e critical → high, tanto no modo local quanto na autorização do modo LLM. Exemplo: “abra um incidente high do catalog”. Os valores high/medium/low continuam aceitos; ferramentas e banco preservam esses valores canônicos. Use um único serviço cadastrado e uma severidade por pedido. A política do modo LLM continua exigindo comando direto no formato indicado.

## Medição de contexto por turno

`POST /chat` retorna `metrics.promptTokens` com a soma do usage real de entrada de todas as chamadas OpenRouter do turno, incluindo chamadas que solicitam ferramentas. Se uma chamada não fornecer contagem válida, o campo será `null`. No modo local, vale zero. Reflexão e consolidação assíncronas não entram nessa contagem.

`metrics.contextBreakdown` estima o contexto enviado por fonte: `system`, `history`, `memories`, `currentMessage`, `toolDefinitions` e `toolMessages`. O objeto informa `estimated: true`, `method: "chars/4"`, `scope: "turn"` e `total`. Cada mensagem serializada em JSON é estimada com comprimento UTF-16 dividido por quatro, arredondado para cima; definições de ferramentas não vazias são estimadas como conjunto. Reenvios contam novamente. Esse total não precisa coincidir com o tokenizer do provedor. Estratégias LLM personalizadas antigas sem instrumentação recebem contagem e breakdown indisponíveis.

Com o servidor iniciado, execute em Bash (Git Bash ou WSL no Windows), com curl e Node.js 22 disponíveis:

~~~sh
CHAT_URL=http://localhost:3000/chat CHAT_USER_ID=operador CHAT_TURNS=3 bash scripts/conversa-longa.sh
~~~

O [script](./scripts/conversa-longa.sh) reutiliza a conversa e imprime `turno=1 promptTokens=100`, ou `promptTokens=indisponivel` quando recebe null. Erros encerram a execução com código não zero. Ajuste CHAT_URL à porta do servidor; CHAT_TURNS tem padrão 10 e CHAT_USER_ID, operador. Em modo LLM, a execução real pode consumir créditos. Os testes usam servidor/modelo fake, sem chamadas pagas. Veja os [contratos](./specs/011-medicao-contexto/contracts/README.md).

### Métricas no chat interativo

Ao executar `npm run chat`, cada resposta exibe `promptTokens` e `contextBreakdown` em JSON. `promptTokens` é o uso informado pelo provedor, acumulado nas chamadas do turno; fica null quando indisponível. No modo local é 0. `contextBreakdown` é uma estimativa identificada por `estimated: true` e `method: "chars/4"`, acumulada por turno, incluindo sistema, histórico, memórias, mensagem atual, definições e mensagens de ferramentas. Sua soma estimada não precisa coincidir com a contagem real do provedor. O aprendizado assíncrono é separado dessa medição.

## Sumarização incremental do histórico

O chat envia oito mensagens anteriores e reutiliza um resumo por conversationId. Quando pelo menos oito novas mensagens saem da janela, ele mescla o trecho antigo com o resumo anterior e persiste texto, through_seq e revision em conversation_summaries. Não apaga messages e não recalcula a cada pedido. Até sete mensagens antigas podem aguardar o próximo lote fora do prompt.

O prompt preserva decisões, fatos, incidentes abertos/resolvidos e pendências em tópicos telegráficos, descartando cumprimentos. A saída tem no máximo 600 unidades UTF-16, equivalentes a 150 tokens **estimados** por chars/4, sem garantir contagem real de tokenizer.

No modo LLM configurado, a sumarização é habilitada por padrão e requer suporte a saída estruturada JSON Schema. SUMMARIZATION_ENABLED=0 desabilita novas gerações e mantém o uso do resumo persistido. Modo local não chama provedor automaticamente; a janela continua oito.

O npm run chat mostra contextBreakdown.summary, summaryCalls, summaryPromptTokens e summaryStatus. O evento summarize aparece apenas após confirmação no banco. HTTP inclui evento no trace do pedido proprietário e emite metadados sanitizados em stderr; o CLI apresenta o mesmo evento sem duplicação. Uso do resumo é separado de promptTokens/llmCalls da estratégia principal e do aprendizado assíncrono.

Falhas preservam o último resumo válido e usam cooldown de 60 segundos. Cada atualização tem até quatro chamadas, 6000 tokens estimados por payload e prazo de 30 segundos dentro dos 180 segundos do turno. Resumo, histórico e memórias não autorizam executar ordens antigas.

Veja o [guia da feature 012](./specs/012-sumarizacao-historico/quickstart.md) e a [demonstração offline com fake](./specs/012-sumarizacao-historico/example.ts).

## Orçamento de contexto por seção

O [ContextBuilder](./src/context/context-builder.ts) prepara uma base única para todas as estratégias de resposta. Sistema e mensagem atual permanecem completos. Os tetos usam a estimativa chars/4 sobre cada mensagem serializada em JSON, incluindo rótulos e metadados:

| Variável | Padrão | Corte quando excede |
| --- | --- | --- |
| CONTEXT_BUDGET_SUMMARY | 200 | Remove linhas finais inteiras do resumo |
| CONTEXT_BUDGET_HISTORY | 1200 | Remove mensagens antigas inteiras, mantendo um sufixo de até 8 candidatas |
| CONTEXT_BUDGET_MEMORIES | 300 | Remove fatos com menor score; empate preserva os recebidos primeiro |

No PowerShell, defina os tetos antes de iniciar o chat:

~~~powershell
$env:CONTEXT_BUDGET_SUMMARY = "100"
$env:CONTEXT_BUDGET_HISTORY = "600"
$env:CONTEXT_BUDGET_MEMORIES = "150"
npm run chat
~~~

Zero omite a seção. Valores inválidos bloqueiam o startup; os limites são independentes e não alteram dados no banco. A geração do resumo continua com teto próprio de 150 tokens estimados; o orçamento de contexto inclui também seu rótulo/JSON.

HTTP e chat interativo exibem metrics.contextPruning com summaryLinesDropped, historyMessagesDropped e memoriesDropped, contados uma vez por turno. historyMessages/recalledMemories indicam itens selecionados disponíveis à estratégia. No modo local o consumo continua zero.

Os tetos valem por chamada; contextBreakdown soma cada envio do turno. Ferramentas mantêm definições e trilha assistant/tool completas. Não há teto global nem garantia de caber na janela do provedor: sistema, atual e ferramentas também consomem contexto. Veja o [guia](./specs/013-context-builder-orcamentos/quickstart.md) e o [exemplo offline](./specs/013-context-builder-orcamentos/example.ts).


## Grafo unificado de produção

A [feature 014](./specs/014-grafo-unificado/spec.md) integra o modo LLM ao [grafo solicitado](./src/graph/production-GraniteSpeechProcessor.ts): contexto → roteador → estratégia → resposta. O roteador usa withStructuredOutput com JSON Schema e tabela de decisão no prompt.

| strategy | Fluxo |
| --- | --- |
| react | Modelo e ferramentas em ciclo até responder |
| planExecute | Plano sem ferramentas, depois execução com ferramentas |
| reflect | Rascunho com consultas quando necessárias, depois revisão final sem ferramentas |

POST /chat aceita strategy opcional. Quando enviado, o grafo executa essa rota e registra override true sem chamar o modelo roteador. Sem strategy, a decisão é automática por turno; a escolha anterior não vira preferência persistida.

~~~json
{ "userId": "operador", "message": "Planeje a consulta e liste os serviços", "strategy": "planExecute" }
~~~

Todos os eventos do trace contêm node. O evento route identifica node roteador, route, reason público e override. A justificativa livre do modelo não é exposta. O CLI também mostra esses eventos e evita duplicar summarize.

A mesma decisão fica disponível em metrics.route e metrics.routeReason, tanto no automático quanto no override. Para consultar no formato da referência:

~~~bash
curl -s http://localhost:3000/chat -H 'content-type: application/json' -d '{"message":"quantos alertas críticos?","userId":"u-42"}' | jq '.metrics | {route, routeReason}'
~~~

O limite de dez chamadas LLM por turno é compartilhado entre roteador, planejamento/execução/revisão. promptTokens soma usage efetivo de roteamento e geração; JSON Schema do roteador entra na estimativa de toolDefinitions. Resumo/aprendizado continuam separados. CHAT_MODE=local mantém consumo LLM zero; strategy válido indisponível retorna 422 e inválido retorna 400 antes de efeitos.

O modo automático requer suporte do modelo a JSON Schema; openrouter/free não garante essa capacidade. Erro de roteamento não escolhe outra estratégia silenciosamente nem repete ferramentas.

Demonstração offline, sem chave ou rede externa:

~~~powershell
node --import tsx specs/014-grafo-unificado/example.ts
~~~

Ver [contratos](./specs/014-grafo-unificado/contracts/README.md), [guia](./specs/014-grafo-unificado/quickstart.md) e [evidências de validação](./specs/014-grafo-unificado/validation.md). A aplicação passou em typecheck e 294 testes no Node 22.20.0. A checagem conjunta de exemplos tem uma ressalva preexistente na feature 002, descrita nas evidências.

### Resiliência de modelo

No modo LLM, `OPENROUTER_MODEL` seleciona o primário e `OPENROUTER_MODEL_FALLBACK` configura uma reserva opcional, usando a mesma chave OpenRouter. Reserva ausente mantém retry do primário; valor informado vazio, inválido ou igual ao primário após trim impede a inicialização antes da abertura de recursos. Não há leitura de `.env`.

A [fábrica](./src/llm/model.ts) cobre roteador e todas as inferências das três estratégias. Cada inferência começa no primário: até duas tentativas físicas para falhas transitórias, com uma espera cancelável de 500 ms, e uma tentativa na reserva. Saída inválida permite reserva direta. 400/401/402/403/404 genéricos são terminais, sem interpretar mensagens do provedor para trocar modelos. Resumo, aprendizado e ferramentas mantêm suas políticas próprias.

O trace inclui `fallback` com `node`, `inferenceId`, `fromModel`, `toModel`, `reason` e `primaryAttempts`, antes do envio à reserva; isso registra ativação, sem afirmar sucesso. `metrics.modelUsed` identifica o modelo da resposta final válida: ID efetivo informado pelo provedor ou ID configurado quando ausente. Aliases podem continuar opacos. No modo local, o campo é null.

Cada envio conta no mesmo teto de dez chamadas LLM e 180 segundos do turno, inclusive retries/reserva; os limites não aumentaram. A estimativa acumula os payloads enviados. Um envio sem usage válido torna `promptTokens` null. Recuperação não reinicia contexto, rota, planos já aceitos ou ferramentas, nem concede nova autorização para mutação.

Esgotamento recuperável retorna HTTP 503 `MODEL_UNAVAILABLE`; quando houve reserva, `diagnostics.trace` preserva somente eventos fallback sanitizados. Limite permanece 422, prazo 504 e falha terminal de credencial/payload 502. Falha não grava um par de mensagens de sucesso; efeitos anteriores de ferramentas podem permanecer, sem rollback global ou reenvio automático do turno. CLI também mostra o diagnóstico.

Ver [contratos da resiliência](./specs/015-resiliencia-modelo/contracts/README.md), [guia de validação](./specs/015-resiliencia-modelo/quickstart.md) e [tarefas](./specs/015-resiliencia-modelo/tasks.md). Para testes com reserva, `modelFactory(modelId)` injeta ambos os adaptadores; a fábrica explícita é a origem dos modelos do grafo. `modelClient` pode continuar atendendo resumo/aprendizado; hooks opacos sem fábrica e com reserva são rejeitados antes de I/O.


## Status agregado dos requests

`GET /status?since=24` consulta os snapshots finais nas últimas 24 horas (padrão), com `since` inteiro de 1 a 720 horas. Retorna `summary`, `byRoute` e `byModel`: total, succeeded, error, cancelled, tokens, custo USD e p50/p95 de `durationMs`. Falhas 4xx/5xx entram em error; cancelamentos têm contagem própria. A janela usa finishedAt e inclui os dois limites.

~~~powershell
curl.exe -s "http://127.0.0.1:3000/status?since=24"
~~~

Tokens prompt/completion/total e custo mostram `knownSum`, `total` e `unknownRequests`: total null significa informação incompleta, preservando o subtotal conhecido. Custo é string decimal (por exemplo "0.0012"). Cada envio explicitamente configurado com sufixo `:free` tem custo zero; fallback para gratuito não apaga custo pago/desconhecido anterior. Roteamento, resumo do proprietário e tentativas entram uma vez; estimativas de contexto não são tokens faturados.

Rota significa estratégia do agente. O grupo de modelo usa o modelo final do request e reúne o consumo do atendimento inteiro, inclusive outras tentativas/modelos. Dimensões indisponíveis ficam no grupo null. Registros antigos continuam disponíveis e têm cobertura conservadora, sem custo inventado ou backfill de uso.

A consulta não cria requests/traces, não executa chat/modelo e não retorna IDs individuais, mensagens ou usuários. A nova contabilidade fica em request_usage, confirmada junto ao snapshot, preservando requests/trace_events e GET /requests/:id.

Ver [contrato](./specs/017-status-requests/contracts/README.md), [quickstart](./specs/017-status-requests/quickstart.md) e [evidências](./specs/017-status-requests/validation.md).

## War Room web

A interface em [web/](./web/README.md) integra chat, trace tipado e aprovação de ações com a API existente. Execute `npm --prefix web ci` e `npm --prefix web run dev`; abra http://127.0.0.1:5173/opspilot/ e informe a URL da API na engrenagem.

Para desenvolvimento entre origens, configure `OPSPILOT_CORS_ORIGINS` no processo da API como JSON array de origens permitidas, por exemplo `["http://127.0.0.1:5173"]`. Sem configuração, chamadas de mesma origem e clientes sem Origin continuam disponíveis. A UI usa `approvalMode: "required"`: 202 representa proposta pendente, não ação executada; clientes legados sem esse campo preservam o comportamento anterior.

[Contratos da War Room](./specs/018-war-room-web/contracts/README.md) · [Execução e validação](./web/README.md).


## Publicação da interface no GitHub Pages

O [workflow de publicação](./.github/workflows/deploy.yml) instala, testa e gera somente a interface web com Node 22. Valida a distribuição e o carregamento no navegador antes de enviar web/dist por upload-pages-artifact e publicar por deploy-pages. A implementação está disponível localmente; nenhum commit, push ou deploy remoto foi realizado nesta feature.

Antes da primeira publicação:

1. Confirmar o destino público. O padrão do repositório atual é /notas-api/; manter /opspilot/ em produção exige um destino compatível. A base local continua /opspilot/.
2. Em Settings → Pages → Build and deployment, selecionar Source: GitHub Actions. Conferir o ambiente github-pages e sua proteção para main.
3. A base de produção é obtida automaticamente dos metadados Pages; não é necessário criar variável. Opcionalmente, definir **PAGES_BASE_PATH** em Settings → Secrets and variables → Actions → Variables para exigir um caminho específico. Se definida, a variável deve corresponder aos metadados Pages. A base local do Vite permanece `/opspilot/`.
4. Após revisar e autorizar a disponibilização do workflow no remoto, push em main publica automaticamente. Para disparar manualmente: Actions → Publish War Room to Pages → Run workflow → main. Outra branch não publica. Consulte o run e a URL do ambiente somente após o step de deploy concluir.

O build usa contents: read e pages: read; somente deploy recebe pages: write e id-token: write. As actions estão fixadas por SHA. O grupo de concorrência serializa as publicações, e uma checagem após as regras de ambiente impede publicar revisão diferente do HEAD atual de main. Rerun antigo pode terminar sem deploy; isso não significa que o site foi atualizado.

O Pages serve apenas a interface estática. O uso operacional exige uma API separada acessível por HTTPS, configurada pela engrenagem, com CORS permitindo a origem exata do site. No domínio padrão deste proprietário, a origem é https://caiomslima.github.io, sem caminho. A interface bloqueia o envio à própria origem Pages ou a uma API HTTP nesse host e orienta configurar HTTPS. Chaves de modelo e SQLite permanecem no backend.

404 de JS/CSS indica conferir base versus URL publicada; falha de metadados indica conferir Pages/Source/permissões; bloqueio do deploy exige conferir ambiente e branch. Falha de chat exige conferir a API, HTTPS e CORS. Não repita uma mutação automaticamente após perda de resposta. Veja [comandos de validação e diagnóstico](./web/README.md), [decisões pendentes](./specs/019-web-pages-actions/spec.md) e [evidências](./specs/019-web-pages-actions/validation.md).

## Modo equipe

No modo LLM, selecione `strategy: "team"` em `POST /chat` ou execute `npm run chat -- --strategy team`. Sem seleção explícita, o roteamento automático anterior é preservado.

O supervisor usa saída estruturada `next/brief` sobre um blackboard isolado por request. O analista usa apenas leituras e relata fatos, o planejador não recebe ferramentas e o executor mantém a autorização e o fluxo de aprovação dos incidentes. `next: "done"` encerra a coordenação.

O limite é de oito handoffs para especialistas, sujeito também aos dez envios LLM globais, às ferramentas e ao prazo existentes. Supervisor e retry/fallback consomem o orçamento global; trocar de papel não o reinicia.

“Ver raciocínio” reconhece **Handoff** com origem, destino e objetivo público. O brief privado não é serializado. Requests team usam snapshots v3, mantendo a consulta de registros v1/v2 e o agrupamento team em `GET /status`.

Veja [uso e verificação](./specs/020-modo-equipe/quickstart.md), [contratos](./specs/020-modo-equipe/contracts/README.md) e [evidências](./specs/020-modo-equipe/validation.md).
