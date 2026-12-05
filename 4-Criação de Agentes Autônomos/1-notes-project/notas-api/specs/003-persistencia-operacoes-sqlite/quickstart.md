# Executar e validar operações SQLite

## Chat HTTP local

As respostas agora incluem listas numeradas e rótulos em Markdown, conforme a referência visual: quantidade de incidentes, ID/título, serviço, severidade e estado. Registros resolvidos mostram data e resumo; alertas/serviços têm detalhes e runbooks têm orientações numeradas. O campo data permanece estruturado e mode continua local. No terminal os asteriscos de Markdown aparecem como texto, como na imagem de referência. Reinicie o servidor após atualizar o código.

Inicie ou reinicie o servidor com `npm run dev`. Em outro terminal PowerShell:

```powershell
$body = @{ message = "o p99 do checkout passou de 2 segundos, abra um incidente sev2" } | ConvertTo-Json
$resposta = Invoke-RestMethod -Uri "http://localhost:3000/chat" -Method Post -ContentType "application/json; charset=utf-8" -Body ([System.Text.Encoding]::UTF8.GetBytes($body))
$resposta.answer
```

Equivalente no Bash, com jq instalado:

```bash
curl -s localhost:3000/chat -X POST \
  -H 'Content-Type: application/json' \
  -d '{"message":"o p99 do checkout passou de 2 segundos, abra um incidente sev2"}' | jq -r '.answer'
```

A rota também aceita o JSON bruto com o Content-Type padrão de curl -d, conforme o exemplo original. No Windows não é necessário instalar jq: Invoke-RestMethod já converte a resposta. Cada execução da ordem de abertura cria um novo incidente; o interpretador não deduplica mensagens.

O chat retorna answer, action, data e mode local. A frase executa uma ordem explícita, sem medir p99. Comandos locais: liste serviços/alertas/incidentes, consulte o runbook do checkout, abra um incidente sev2 do checkout, resolva o incidente <UUID> resumo: <texto>. Mensagens fora desse conjunto pedem esclarecimento; não há LLM ou chave de API.

Referências: [contratos](./contracts/README.md), [modelo](./data-model.md), [tarefas](./tasks.md).

Pré-requisitos: dependências do projeto instaladas e Node.js com node:sqlite. Mínimo proposto: Node.js 22.13; ambiente de validação disponível: Node.js 24.16.0. Não instalar um pacote SQLite.

Na raiz do projeto:

```powershell
npm run ops -- list_services
npm run ops -- list_alerts
npm run ops -- list_incidents
npm run bench:ops
node --import tsx specs/003-persistencia-operacoes-sqlite/example.ts
npm test
npm run typecheck
npm exec -- tsc --project specs/tsconfig.json
```

As três primeiras operações inicializam ./data/opspilot.db e aplicam o seed idempotente. Para outro arquivo, definir OPSPILOT_DB antes de executar; caminhos relativos são resolvidos pelo diretório atual. OPSPILOT_DB=:memory: funciona durante uma execução, mas invocações CLI independentes não compartilham esse banco.

O [exemplo](./example.ts) usa :memory:, consulta serviços/alertas/runbook, abre e resolve um incidente e fecha a composição. Não grava no banco pessoal. O benchmark usa mock determinístico; datas e IDs do cenário são reproduzíveis, tempo de execução varia.

Testes abrangem seed, rollback, filtros, constraints SQL, persistência em arquivo, errors e tools nas duas implementações. O funcionamento no Node.js 22 deve ser validado nesse runtime antes de declarar essa compatibilidade testada.

Não há migração destrutiva: um banco incompatível falha sem ser apagado. O domínio de tarefas continua usando sua persistência anterior.
