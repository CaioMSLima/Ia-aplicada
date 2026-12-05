# Pesquisa — Integração Codex/MCP

Referências: [spec](./spec.md), [plano](./plan.md).

## Fontes e evidências

Consolidação da consulta oficial já realizada nesta conversa em 2026-10-25: a [documentação MCP do Codex](https://developers.openai.com/codex/mcp) estabelece configuração em config.toml, escopo local para projetos confiáveis e campos command, args, cwd e env para stdio. O exemplo Cursor não deve ser copiado como JSON para Codex nem depender de ${workspaceFolder}.

Inspeções locais novas nesta fase:

- Os testes da feature 005 já usam Client/StdioClientTransport e node:test, cobrindo descoberta, chamadas, persistência, stdout, EOF e startup inválido.
- O manifesto já contém SDK 1.32.2 e tsx; não instalar outro SDK.
- Python 3.14.5 importa tomllib com sucesso; pode validar a sintaxe da configuração de forma pontual, sem dependência da aplicação.
- Get-Command codex não encontrou executável no PATH. Versão/superfície do cliente e leitura efetiva de configuração local não confirmadas.
- .codex/config.toml estava ausente na especificação; verificar novamente antes da futura escrita.

## Alternativas e decisões

Configuração global exigiria alterar preferências fora do projeto; rejeitada pelo escopo. Execução via npm demandaria --silent; preferir Node direto. Cwd implícito depende do host; preferir caminho absoluto conhecido. Duplicar servidor/tools criaria contratos divergentes; reutilizar a feature 005.

Não criar parser TOML por regex. Usar tomllib como ferramenta de validação disponível, sem torná-lo requisito dos testes npm. O smoke test precisa consumir os valores extraídos da configuração real para detectar caminhos/argumentos incorretos; repetir um comando hardcoded não demonstra que a configuração entregue funciona.

## Limites

Não houve conexão Codex, escrita de configuração ou novo teste MCP nesta fase. O teste com SDK comprova servidor/comando, não registro de tools no cliente atual. A confirmação no Codex exige uma verificação separada após carregar a configuração e respeitar a confiança do projeto.

## Atualização da implementação — 2026-10-25

Configuração local criada após confirmar novamente sua ausência. Node e Python encontrados; CLI codex continua fora do PATH. tomllib validou o TOML real e o SDK iniciou o comando extraído com override :memory:, handshake/listTools/list_alerts e fechamento bem-sucedidos. Nenhuma dependência nova foi instalada.

O catálogo da sessão já continha mcp__opspilot__list_alerts, mcp__opspilot__open_incident e mcp__opspilot__resolve_incident antes da escrita local. Uma chamada somente de leitura a list_alerts retornou três alertas firing. A existência dessa conexão é confirmada, mas sua origem e a carga do novo arquivo não são: manter pendente a confirmação após recarga, sem investigar configuração global ou presumir qual host está fornecendo as tools.
