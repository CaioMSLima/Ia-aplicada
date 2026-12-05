# Guia — Integração Codex/MCP

Referências: [spec](./spec.md), [plano](./plan.md), [contratos](./contracts/README.md).

Status: configuração local criada e comando extraído do TOML validado com SQLite :memory:. As três tools já estavam disponíveis nesta sessão antes da criação do arquivo; a leitura do novo arquivo pelo cliente após recarga permanece pendente.

## Pré-requisitos

Runtime Node compatível com node:sqlite, dependências locais instaladas e cliente Codex com suporte à configuração MCP local em projeto confiável. A validação pontual TOML pode usar Python 3.11+ com tomllib; Python 3.14.5 está disponível nesta máquina. Python não é dependência do servidor.

## Configuração entregue e ativação

A [configuração local](../../.codex/config.toml) contém:

```toml
[mcp_servers.opspilot]
command = "node"
args = ["--import", "tsx", "src/mcp/server.ts"]
cwd = 'C:/Users/caiom/OneDrive/Desktop/estudos/Pós em ia aplicada/notas/notas-api'

[mcp_servers.opspilot.env]
OPSPILOT_DB = "./data/opspilot.db"
```

Abra o projeto no cliente Codex com suporte à configuração local. Se solicitado, decida sobre a confiança pelo mecanismo normal do cliente. Recarregue/reinicie esse cliente e confirme as três tools. Não é necessário iniciar o servidor manualmente. Nenhuma configuração global ou política foi alterada.

1. Conferir .codex/config.toml na raiz. O bloco opspilot deve iniciar node/tsx, definir cwd absoluto desta pasta e OPSPILOT_DB como ./data/opspilot.db. Preservar as outras tabelas.
2. Ao mover o projeto, atualizar cwd. Conferir Node no ambiente do cliente; o executável visto pelo terminal pode diferir do ambiente de uma extensão/app.
3. Validar TOML com parser real e executar um smoke test a partir dos campos extraídos, substituindo apenas o banco do processo filho por :memory:. Verificar initialize, listTools, list_alerts e fechamento, sem iniciar HTTP nem gravar dados pessoais.
4. Carregar/recarregar a configuração no cliente Codex suportado. Se o cliente solicitar confiança, o usuário deve decidir no mecanismo normal; não modificar essa política por script.
5. Confirmar a disponibilidade de list_alerts, open_incident e resolve_incident. Só então registrar a conexão no cliente como validada. Uma execução de teste via SDK não substitui essa etapa.

## Regressão disponível

Executar da raiz do projeto:

```powershell
npm test
npm run typecheck
```

Para inspecionar o servidor sem cliente Codex, o comando existente npm run --silent mcp aguarda mensagens MCP; não é um chat interativo. Para testes automatizados já disponíveis:

```powershell
node --import tsx --test src/integration/mcp.test.ts
```

Esse comando valida o servidor existente; o teste da configuração entregue deve adicionalmente usar seus valores TOML reais.

## Diagnóstico e evidências

Se não aparecerem tools, conferir suporte do cliente, confiança do projeto, recarga e conflito de configuração antes de alterar o servidor. Em erro de comando, conferir Node/PATH, dependências e cwd. Em falha do banco, conferir OPSPILOT_DB e acesso ao diretório; diagnósticos devem estar em stderr.

O executável codex não foi encontrado no PATH. A superfície/versão do cliente que hospeda a sessão não foi confirmada. A sessão já anunciou as três tools e list_alerts funcionou antes da criação do arquivo local; a origem dessa conexão não foi inspecionada. Portanto, não atribuir essa conexão ao arquivo recém-criado.

Não foi criado example.ts: esta feature entrega configuração, e os clientes/testes da feature 005 já exercitam a API do SDK. Nenhuma configuração global, .env ou incidente pessoal deve ser alterado por este roteiro.

## Evidências — 2026-10-25

Python/tomllib parseou o arquivo real, e o cliente temporário do SDK consumiu os valores extraídos command/args/cwd/env. O smoke test sobrescreveu somente OPSPILOT_DB no filho para :memory:, confirmou opspilot/1.0.0, descobriu exatamente as três tools e recebeu três alertas firing. Cliente/transporte foram fechados sem erros de protocolo. Nenhum incidente pessoal foi criado ou alterado.

Para conferir somente a sintaxe TOML da raiz, sem iniciar o servidor nem imprimir o arquivo:

```powershell
python -c "import tomllib; tomllib.load(open('.codex/config.toml', 'rb')); print('TOML valido')"
```

Runtime disponível: Node v24.16.0 e Python 3.14.5. Node 22 não foi executado nesta validação. A evidência de regressão está em [tarefas](./tasks.md).
