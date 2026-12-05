# Contratos — Codex/MCP OpsPilot

Referências: [spec](../spec.md), [plano](../plan.md), [modelo](../data-model.md).

Status: configuração local instalada e comando validado com banco em memória. A sessão já tinha as três tools disponíveis antes da instalação; a carga do novo arquivo após recarga do cliente permanece pendente.

## Cliente e processo

Entrada: tabela local mcp_servers.opspilot em .codex/config.toml. O cliente inicia node com args --import, tsx, src/mcp/server.ts e cwd da raiz; env configura OPSPILOT_DB. Não há shell, HTTP ou leitura de .env nesse contrato.

Saída: initialize anuncia name opspilot/version 1.0.0; tools/list apresenta somente list_alerts, open_incident e resolve_incident. Os [contratos do servidor](../../005-mcp-server-opspilot/contracts/README.md) permanecem a fonte das entradas/resultados/erros operacionais, sem cópia de schemas.

O smoke test consulta list_alerts sem filtro e recebe content textual com JSON dos alertas firing; usa :memory: no ambiente do filho. stdout contém somente JSON-RPC MCP. stderr pode conter diagnósticos e warnings do runtime.

## Falhas e recuperação

| Situação | Evidência/ação esperada |
| --- | --- |
| TOML inválido ou definição conflitante | Reportar a localização/conflito; não sobrescrever configurações. |
| Node ausente no PATH | Corrigir ambiente do cliente; não instalar runtime automaticamente. |
| tsx/SDK ausentes | Instalar dependências do projeto em etapa autorizada; não baixar pacotes durante smoke test. |
| cwd incorreto/projeto movido | Atualizar cwd absoluto e conferir a entrada relativa. |
| SQLite inacessível | Diagnóstico stderr do servidor; conferir ambiente/caminho. |
| Configuração não carregada | Verificar suporte da superfície Codex, confiança e recarga; não afirmar conexão. |
| Cliente não disponível para inspeção | Entregar evidências de parser/processo e manter conexão no cliente pendente. |

Não alterar políticas de aprovação, confiança ou configurações globais como recuperação automática. Não usar criação de incidentes pessoais para testar integração.
