# Plano técnico — Integração Codex/MCP OpsPilot

Origem: [spec](./spec.md). Referência: [constituição](../constitution.md).

Status: plano executado após /speckit.implement. Configuração local instalada e processo validado; evidências atuais em [tarefas](./tasks.md). As propostas abaixo preservam o histórico do planejamento. Revisão humana final e confirmação de carga da configuração pelo cliente após recarga permanecem pendentes.

Complementos: [pesquisa](./research.md), [modelo](./data-model.md), [contratos](./contracts/README.md), [guia](./quickstart.md).

## 1. Arquitetura e arquivos afetados

Fluxo: Codex → definição MCP local → processo Node/tsx → servidor stdio existente → handlers → OpsService → OpsStore SQLite. A integração não importa o entrypoint HTTP nem altera domínio, schemas ou store.

| Arquivo relativo à raiz | Entrega na implementação |
| --- | --- |
| .codex/config.toml | Definição local mcp_servers.opspilot, preservando qualquer configuração preexistente. |
| README.md | Orientação curta para uso pelo Codex e link para o guia. |
| specs/006-integracao-codex-mcp/quickstart.md | Comandos e evidências reais de validação, ativação e diagnóstico. |
| specs/006-integracao-codex-mcp/checklists/requirements.md | Progresso efetivo e pendências de conexão no cliente. |

Não adicionar dependência de runtime ou parser TOML à aplicação. A configuração estática, reversível e de baixo impacto não exige um novo subsistema ou testes unitários que apenas repitam seus valores. A validação significativa será sintaxe TOML mais execução do comando realmente extraído do arquivo, além da regressão existente.

## 2. Configuração proposta

Tabela mcp_servers.opspilot: command node; args --import, tsx, src/mcp/server.ts; cwd absoluto da raiz confirmada no ambiente. Usar caminho com barras / e string TOML literal para preservar espaços/acentos. Não usar a variável de Cursor ${workspaceFolder}, interpolação de shell ou dependência do diretório de onde a sessão foi aberta.

Tabela mcp_servers.opspilot.env: OPSPILOT_DB = ./data/opspilot.db. Sem --env-file, dotenv, novas credenciais ou alteração de políticas. O comando direto evita banners npm e usa a mesma entrada da feature 005.

Antes de escrever, verificar novamente se o arquivo existe. Se existir, ler somente a configuração local, preservar tabelas/comentários e alterar apenas a definição opspilot autorizada. Não substituir o arquivo inteiro nem ler configurações globais que possam conter segredos. Em TOML inválido ou conflito com uma definição opspilot diferente, apresentar o conflito concreto sem sobrescrevê-lo.

## 3. Modelos, schemas e contratos

Não há novas entidades, schemas Zod, tabelas ou contratos operacionais. As três tools permanecem definidas pelo registro compartilhado. O SDK gera a descoberta a partir dos schemas existentes. A configuração do cliente é TOML, validada por um parser TOML real, não por regex/JSON.parse.

Usar o Python local com tomllib para uma validação pontual na implementação: ler somente a configuração deste projeto, extrair command/args/cwd/env de opspilot e fornecer esses valores como JSON ao cliente de smoke test. Python 3.14.5 com tomllib foi confirmado nesta fase; isso não passa a ser requisito do servidor ou do npm test. Em outra máquina, uma ferramenta equivalente de validação TOML é suficiente.

O smoke test será temporário, executado da raiz por Node/tsx com o SDK já instalado. Não persistir snapshots pessoais nem novos parsers no domínio. Incluir no relatório os valores não sensíveis efetivamente usados e os resultados; não armazenar dump de ambiente.

## 4. Estratégia de validação

1. Parsear o TOML e verificar a definição local, cwd existente, entrada do servidor e valores esperados. Conferir o diff para garantir preservação das outras tabelas. Não carregar o arquivo global nem .env.
2. A partir dos valores extraídos, criar StdioClientTransport/Client do SDK. Substituir somente OPSPILOT_DB por :memory: no ambiente do processo filho antes de iniciá-lo. Não alterar temporariamente o arquivo real: isso evita que outra sessão conecte ao banco de teste por acidente.
3. Completar initialize e verificar identidade opspilot/1.0.0. Validar exatamente list_alerts/open_incident/resolve_incident e chamar list_alerts com arguments {}. Esperar três alertas firing da fixture isolada; conferir os estados, não apenas a contagem. Não abrir/resolver incidentes no banco pessoal.
4. Capturar stderr separadamente e falhas de parsing do transporte desde o início. Reutilizar os testes node:test da feature 005 para auditoria de stdout, erro de startup e EOF. Se houver necessidade de novo caso, estender a suíte existente apenas para uma lacuna concreta, sem duplicar o servidor.
5. Fechar cliente/transporte em finally, impor prazo de conexão/execução e encerrar somente o processo criado pelo teste em caso de falha. Sem espera fixa ou dependência de rede. Não considerar encerramento forçado de último recurso como teste de fechamento bem-sucedido.
6. Executar npm test e npm run typecheck. Se documentos de exemplos forem alterados, executar também a checagem conjunta de specs. Os 117 testes verdes da feature 005 são histórico, não resultado novo desta feature.
7. Separadamente, recarregar o cliente Codex suportado e verificar que ele anuncia as tools. Não substituir essa evidência por um teste com Client do SDK. Não instalar CLI, alterar confiança ou executar operações pessoais só para provar conexão.

Rastreabilidade: CA-1 por parser/diff; CA-2 por comando extraído/handshake no caminho real; CA-3 por ambiente estático e override isolado; CA-4 pelos testes stdio existentes e captura do smoke test; CA-5 por listTools/list_alerts; CA-6 por verificação no cliente e registro honesto de pendências; CA-7 pelo guia; CA-8 por regressão e isolamento.

## 5. Decisões e trade-offs

| Tema | Decisão e consequência |
| --- | --- |
| Escopo | Configuração local ao projeto; preservar integrações globais. |
| Cwd absoluto | Funciona no caminho Windows atual; requer atualização ao mover/copiar o projeto. |
| Node no PATH | Usa o runtime do cliente; diagnosticar indisponibilidade sem instalar automaticamente. |
| Banco | Mesmo caminho padrão da aplicação; validar processos somente com override isolado. |
| TOML | Parser real para validação pontual; sem nova dependência de aplicação. |
| Cliente | Suporte documentado a projetos confiáveis não prova suporte carregado nesta sessão. |
| Testes | Reutilizar a suíte node:test existente e realizar smoke test baseado no arquivo entregue. |

## 6. Riscos e pendências

O Get-Command codex não retornou executável nesta sessão. Isso não prova ausência de extensão/app: a versão e a superfície efetivas continuam a verificar. Se não houver forma de recarregar/inspecionar o cliente durante a implementação, entregar configuração e teste do processo, mantendo explicitamente pendente a confirmação das tools no Codex.

Não ampliar o escopo para instalar Codex, editar configuração global ou trocar de formato para outro host. Se o cliente real não carregar TOML local, registrar a incompatibilidade e solicitar decisão com evidências antes de mudar o destino da configuração.

O diretório contém caminho pessoal. Não commitar nem publicar nesta tarefa; ao compartilhar a configuração, documentar a adaptação do cwd. Nenhum segredo é necessário. Revisão humana do plano e das próximas tarefas permanece pendente; nenhuma ativação é presumida.
