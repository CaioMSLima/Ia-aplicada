# Tarefas — Integração Codex/MCP OpsPilot

Origem: [spec](./spec.md), [plano](./plan.md) e [constituição](../constitution.md).
Complementos: [pesquisa](./research.md), [modelo](./data-model.md), [contratos](./contracts/README.md) e [guia](./quickstart.md).

Status: implementação solicitada por /speckit.implement. Configuração local criada e validada; tarefas 1 a 5 concluídas. A tarefa 6 permanece pendente da confirmação da carga do novo arquivo após recarga do cliente. Revisão humana final não presumida; nenhum commit realizado.

- [x] 1. Verificar o ambiente de entrega e preservar configurações existentes.
  Dependências: solicitação de implementação após revisão dos artefatos.
  Pronto: raiz absoluta, Node/dependências locais e eventual configuração .codex/config.toml novamente verificados. Identificar a superfície/versão Codex quando acessível; distinguir CLI não encontrada de ausência de extensão/app. Registrar conflitos concretos antes de sobrescrever uma definição opspilot diferente ou TOML inválido. Não ler .env/configuração global, instalar cliente ou alterar confiança. Lacuna de acesso ao cliente bloqueia somente a confirmação da tarefa 6, não a entrega local (CA-1, CA-2, CA-6).

- [x] 2. Criar a definição MCP local de opspilot.
  Dependência: tarefa 1, sem conflito pendente no arquivo de destino.
  Pronto: .codex/config.toml contém mcp_servers.opspilot com command node, args --import/tsx/src/mcp/server.ts, cwd absoluto da raiz com barras / e env.OPSPILOT_DB = ./data/opspilot.db. Preservar outras tabelas/comentários, sem `${workspaceFolder}`, shell, leitura de .env, npm com banners ou mudança de políticas. Validar sintaxe com parser TOML real e conferir o diff; nenhuma dependência nova de aplicação (CA-1 a CA-4).

- [x] 3. Validar a conexão stdio usando os valores do arquivo entregue.
  Dependência: tarefa 2.
  Pronto: extrair command/args/cwd/env com tomllib disponível e fornecer os valores ao cliente temporário do SDK, sem comando de servidor hardcoded alternativo. Substituir somente OPSPILOT_DB por :memory: no ambiente do filho; não editar o arquivo real para teste. Verificar handshake opspilot/1.0.0, exatamente três tools e list_alerts sem filtro retornando três alertas firing da fixture. Capturar stderr e erros do transporte desde o início; fechar recursos em finally com prazos limitados e limpeza restrita ao processo criado. Registrar falhas sem rede pública ou incidentes pessoais (CA-2 a CA-5).

- [x] 4. Documentar instalação, recarga e diagnóstico no Codex.
  Dependência: tarefa 3, com evidências do comando/configuração.
  Pronto: README e quickstart explicam configuração por projeto, Node/PATH, dependências, cwd com espaços/acentos, alteração ao mover a pasta, OPSPILOT_DB, projeto confiável e verificação de tools. Distinguir servidor aguardando stdio de chat HTTP e orientar diagnóstico sem alterar confiança automaticamente. Não afirmar conexão no Codex apenas com sucesso do SDK. Manter contratos/modelo/pesquisa coerentes com a entrega; example.ts desnecessário para esta configuração (CA-6, CA-7).

- [x] 5. Executar regressão e consolidar as evidências técnicas.
  Dependências: tarefas 3 e 4.
  Pronto: npm test e npm run typecheck passam; suíte node:test existente cobre stdout, EOF e startup inválido, sem duplicar testes para valores estáticos. Validar exemplos se forem alterados. Registrar runtime, comandos, contagens reais, isolamento do banco, parser usado e rastreabilidade CA-1 a CA-8 nos documentos/checklist. Não apresentar os 117 testes históricos como execução atual nem adicionar Python ao requisito do npm test. Conferir diff/formatação e preservação de configurações (CA-4, CA-8).

- [ ] 6. Confirmar as tools disponíveis no cliente Codex.
  Dependências: tarefas 2 a 5 e acesso a um cliente Codex que carregue a configuração local.
  Pronto: após carga/recarga pelo mecanismo suportado, observar opspilot e suas três tools no cliente; registrar superfície/versão quando disponíveis e a evidência de descoberta. Não instalar CLI, editar configuração global ou alterar confiança para forçar o resultado. Se depender de recarga ou ação do usuário, manter esta tarefa pendente e comunicar a ação concreta, com configuração/processo já entregues. Um teste com Client do SDK não conclui esta tarefa. Revisão humana final continua separada (CA-6).

## Pendências e limites

O executável codex não foi encontrado no PATH no planejamento; a superfície real e o carregamento das tools ainda não foram confirmados. Isso é uma dependência da tarefa 6, não prova de ausência de Codex.

Não cadastrar notification, criar incidentes pessoais, modificar servidor/schemas ou conectar outros clientes como parte desta feature. Nenhuma revisão humana final é marcada automaticamente.

## Evidências — 2026-10-25

- Configuração local ausente na verificação prévia; arquivo criado sem alterar configuração global ou arquivos de outros clientes.
- Node/Python encontrados; codex fora do PATH. A superfície/versão do host da sessão não foi confirmada.
- Python/tomllib parseou .codex/config.toml real. Os campos extraídos alimentaram StdioClientTransport, sem substituir command/args/cwd por outra entrada.
- Smoke test: identidade opspilot/1.0.0; list_alerts/open_incident/resolve_incident; três alertas firing; banco do filho :memory:, enquanto o arquivo mantém ./data/opspilot.db; fechamento e transporte sem erros.
- npm test: 117 testes passaram, zero falhas ou testes ignorados; inclui auditoria stdio/EOF/falha de startup existente.
- npm run typecheck: passou. Nenhum exemplo executável foi criado ou alterado; nenhuma dependência foi instalada.
- Runtime Node v24.16.0, Python 3.14.5; Node 22 não executado.
- CA-1 a CA-5 e CA-8: parser, smoke test e regressão. CA-7: guia com adaptação do cwd e diagnóstico. CA-6: documentação entregue; confirmação de carga local após recarga pendente.
- O catálogo desta sessão já anunciava as três tools antes da criação da configuração. A chamada mcp__opspilot__list_alerts retornou três alertas firing, somente leitura. Essa observação confirma disponibilidade atual, sem atribuir sua origem ao arquivo recém-criado.

Próxima ação no cliente: recarregar/reiniciar o Codex com este projeto aberto e verificar opspilot e as três tools. Não é necessário executar o servidor manualmente. Se o host não suportar o arquivo local, registrar a incompatibilidade antes de mudar o escopo para configuração global.
