# Contratos — MCP OpsPilot

Referências: [spec](../spec.md), [plano](../plan.md), [modelo](../data-model.md).

Status: implementado e testado; identidade opspilot/1.0.0 confirmada pelo exemplo do usuário em /speckit.implement. SDK 1.32.2 instalado. Referências abaixo a identidade/SDK propostos correspondem ao histórico do planejamento.

## Transporte e descoberta

MCP stdio com @modelcontextprotocol/sdk 1.32.2 proposto. Cliente inicia processo, completa initialize e chama tools/list pelos métodos do SDK. Identidade proposta: opspilot, versão 1.0.0. Exatamente três tools registradas.

| Tool | Entrada | Dado no resultado de sucesso |
| --- | --- | --- |
| list_alerts | {status?: firing/resolved/all}; default firing | Array de alertas existentes. |
| open_incident | {title, service_id, severity: sev1/sev2/sev3} | Incidente criado, status open. |
| resolve_incident | {id, summary?: string/null} | Incidente resolvido; repetição preserva primeira resolução. |

Descrições e schemas vêm do registro local. Não aceitar campos adicionais, remover required, perder default ou redefinir severity. Cliente usa JSON Schema anunciado pelo SDK; os handlers continuam usando as validações existentes.

## Resultado

Sucesso: CallToolResult com content contendo um item text cujo texto é o JSON do array/objeto operacional. isError ausente ou false. Não adicionar outputSchema manual, structuredContent obrigatório ou outro envelope de dados nesta feature.

Erro previsível no handler: isError true, item text com JSON de error contendo code/message e details de validação quando presentes. Códigos existentes: VALIDATION_ERROR, INCIDENT_NOT_FOUND, SERVICE_NOT_FOUND e OPS_STORAGE_ERROR. Erro inesperado: mensagem genérica, sem SQL/stack. Não declarar sucesso para uma mutação que falhou.

Entrada rejeitada pelo SDK antes do handler ou nome desconhecido produz erro MCP conforme a versão fixada. O teste deve comprovar que a sessão segue disponível, distinguindo isso de queda do processo. Nenhuma exceção de negócio deve virar texto solto no stdout.

## Processo e configuração

Script previsto: mcp = "tsx src/mcp/server.ts". Para cliente que use npm: npm run --silent mcp. Para invocação direta: node --import tsx src/mcp/server.ts. Configurar cwd e OPSPILOT_DB no processo pai antes de iniciar; não ler .env.

stdout contém apenas mensagens do transporte MCP; stderr contém diagnósticos opcionais e warnings do runtime. Sem console.log, banner próprio, servidor HTTP ou chamadas de rede pública. Fechamento do cliente/EOF/sinal ou falha de inicialização deve liberar transporte e conexão sem processo residual.

O serviço reutilizável fica em src/mcp/service.ts; a entrada de processo em src/mcp/server.ts. Importar o serviço não deve conectar stdio nem instalar handlers globais.
