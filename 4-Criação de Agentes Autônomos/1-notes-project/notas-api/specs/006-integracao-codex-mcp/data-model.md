# Modelo — Configuração Codex/MCP

Referências: [spec](./spec.md), [plano](./plan.md), [contratos](./contracts/README.md).

Nenhuma entidade de domínio ou tabela é adicionada. O único novo dado persistido será a configuração do cliente.

| Campo TOML | Tipo | Valor/regra planejada |
| --- | --- | --- |
| mcp_servers.opspilot.command | string | node, resolvido pelo PATH do cliente. |
| mcp_servers.opspilot.args | array de strings | --import, tsx, src/mcp/server.ts, nessa ordem. |
| mcp_servers.opspilot.cwd | string | Caminho absoluto da raiz atual, com espaços e acentos preservados. |
| mcp_servers.opspilot.env.OPSPILOT_DB | string | ./data/opspilot.db; relativo ao cwd. |

Validação: sintaxe TOML por parser real; tabela esperada; comando e diretório utilizáveis; arguments preservados como array, sem concatenação de shell. Outras tabelas não são parte do schema desta feature e devem ser preservadas. Não introduzir schema Zod para a configuração estática.

Estados de entrega: especificada → planejada → configuração escrita → processo validado → carga local confirmada no Codex. Configuração e processo foram validados na implementação. As tools já eram observáveis na sessão antes da escrita, portanto a carga da nova configuração permanece pendente. Esses estados são evidências no checklist, sem nova máquina de estados em código ou banco.

O teste substitui OPSPILOT_DB apenas no ambiente do processo filho por :memory:. Não salvar esse override no arquivo de uso normal e não reutilizar o banco pessoal. Alertas/incidentes continuam com os modelos da feature 005.
