# Notas API — gerenciamento de tarefas

Aplicação de gerenciamento de tarefas com duas interfaces: uma CLI que persiste tarefas em um arquivo JSON e uma API HTTP local que mantém sua coleção em memória. As duas interfaces são independentes e não compartilham dados.

## Preparação

Requisitos: Node.js **22** e npm. Execute os comandos na pasta `notas-api`:

```sh
node --version
npm ci
```

A aplicação usa TypeScript ESM strict e Zod. Não exige banco de dados nem arquivo de ambiente.

## CLI

Execute diretamente, sem iniciar o servidor:

```sh
npm run cli -- create --title "Comprar pão"
npm run cli -- list
npm run cli -- list --filter open
npm run cli -- list --filter done
npm run cli -- complete <id>
npm run cli -- remove <id>
```

Substitua `<id>` pelo UUID retornado na criação. O arquivo padrão é `data/cli-tasks.json`, dentro da aplicação, independentemente do diretório atual. Ele é criado na primeira gravação válida; listar antes disso retorna `[]`.

Para selecionar outro arquivo: `npm run cli -- list --data-file "C:/minhas-tarefas/tasks.json"`. Caminhos relativos são resolvidos a partir do diretório de execução. Use o mesmo arquivo nos comandos da coleção desejada.

A opção antiga `--base-url` é rejeitada com orientação para `--data-file`. A CLI não compartilha nem sincroniza dados com a API.

A CLI escreve JSON em stdout no sucesso e em stderr no erro. Para consumir somente o JSON, use `npm run --silent cli -- list`. Códigos de saída: **0** sucesso, **2** argumentos inválidos e **1** erro de domínio ou armazenamento. Remover retorna `{"id":"...","removed":true}`. Alterações só retornam sucesso após a gravação.

## HTTP

Inicie a API com `npm run dev`. Ela escuta em `http://127.0.0.1:3000`; use `npm run dev -- --port 4000` para outra porta e Ctrl+C para encerrar. Suas tarefas ficam em memória e são independentes do JSON da CLI.

| Operação | Requisição | Resposta |
| --- | --- | --- |
| Criar | `POST /tasks`, JSON `{"title":"Comprar pão"}` | 201, tarefa |
| Listar | `GET /tasks?filter=all` | 200, array de tarefas |
| Concluir | `PATCH /tasks/<id>/complete`, sem corpo | 200, tarefa concluída |
| Remover | `DELETE /tasks/<id>`, sem corpo | 204, sem corpo |

Exemplo completo no PowerShell, com o servidor em execução:

```powershell
$baseUrl = 'http://127.0.0.1:3000'
$task = Invoke-RestMethod -Method Post -Uri "$baseUrl/tasks" -ContentType 'application/json' -Body '{"title":"Comprar pao"}'
Invoke-RestMethod -Uri "$baseUrl/tasks?filter=open"
Invoke-RestMethod -Method Patch -Uri "$baseUrl/tasks/$($task.id)/complete"
Invoke-RestMethod -Method Delete -Uri "$baseUrl/tasks/$($task.id)"
```

Uma tarefa contém `id`, `title` e `status` (`open` ou `done`). O título é obrigatório, tem espaços nas extremidades removidos e aceita de 1 a 120 unidades UTF-16: alguns caracteres, como emojis, ocupam duas unidades. Títulos repetidos são permitidos e recebem IDs diferentes.

Filtros aceitos: `all`, `open` e `done`; omissão equivale a `all`. Filtro vazio, desconhecido, repetido ou parâmetro extra é rejeitado. Concluir novamente retorna sucesso. Tarefas abertas e concluídas permitem remoção; repetir uma remoção ou concluir ID inexistente retorna erro.

Erros usam `{"error":{"code":"...","message":"...","details":[]}}`; `details` aparece apenas quando aplicável. HTTP: 400 para entrada inválida, 404 para tarefa/rota inexistente, 405 para método inválido (com `Allow`), 413 para corpo acima de 16 KiB, 415 para criação sem `application/json` e 500 para falha interna sem detalhes sensíveis. Criação aceita somente `title`; IDs devem ser UUIDs.

## Arquitetura e verificações

Fluxos: CLI → Service → JsonTaskStore e HTTP → Service → InMemoryTaskStore. O [domínio](./src/domain/) permanece sem I/O e o [service](./src/service/task-service.ts) concentra as regras. A [CLI](./src/cli.ts) compõe a persistência JSON; o [servidor](./src/index.ts) compõe a store em memória.

```sh
npm run typecheck
npm run test
```

Os testes cobrem domínio, stores, service, HTTP, CLI em processos reais, recuperação do JSON, separação da API, concorrência, falhas de gravação e interrupção no Windows. Usam arquivos temporários isolados e não acessam suas tarefas.

O [pre-commit](./.githooks/pre-commit) executa typecheck e testes. Para ativá-lo em uma cópia local do repositório:

```sh
git config --local core.hooksPath .githooks
git hook run pre-commit
```

Execute o hook com Node.js 22 disponível no PATH. Uma deny list de comandos destrutivos depende da configuração do agente/ambiente e ainda não foi definida neste repositório; o hook de qualidade não substitui essa proteção.

## Arquivo JSON e recuperação

O documento contém `version: 1` e `tasks`, um array com `id`, `title` e `status`. Dados inválidos ou versão desconhecida geram `STORAGE_FORMAT_ERROR`, preservando o arquivo. Não há reparo ou migração automáticos.

A gravação usa temporário no mesmo diretório, sincronização e renomeação. Um arquivo com sufixo `.lock` impede escritores cooperantes simultâneos. Em caso de `STORAGE_BUSY`, aguarde o outro comando terminar e tente novamente.

Uma interrupção abrupta pode deixar lock órfão. Encerre os comandos da coleção, confirme que não há escritor ativo, faça uma cópia do JSON e remova manualmente apenas o `.lock` correspondente. Temporários órfãos têm o nome do JSON seguido de UUID e `.tmp`; só descarte os dessa coleção após verificar que nenhum comando os utiliza. Não substitua o JSON por um temporário automaticamente.

Falhas de leitura/gravação usam `STORAGE_READ_ERROR` e `STORAGE_WRITE_ERROR`. Se houver falha na limpeza após a substituição, a alteração pode já estar salva: confira a coleção antes de repetir uma criação. Não há garantia absoluta contra queda de energia ou edição externa. Evite arquivos em rede, aliases/symlinks e compartilhamento entre computadores; sincronização e antivírus podem impedir renomeações.

O diretório padrão `data/`, incluindo JSON, locks e temporários, é ignorado pelo Git. Se escolher um arquivo personalizado dentro do repositório, inclua seu caminho no ignore antes de versionar.

## Limites e especificação

A CLI conserva os dados em disco; a API preserva apenas a memória do seu processo. Não há autenticação, edição de títulos, reabertura, paginação ou sincronização entre as interfaces. A escuta HTTP fica restrita à máquina local.

Consulte a [spec 002](./specs/002-persistencia-json-cli.md), o [plano 002](./specs/002-persistencia-json-cli-plan.md) e as [tarefas](./specs/002-persistencia-json-cli-task.md). A [feature 001](./specs/001-gerenciamento-de-tarefas.md) registra o comportamento original; a 002 substitui o compartilhamento e a volatilidade da CLI.
