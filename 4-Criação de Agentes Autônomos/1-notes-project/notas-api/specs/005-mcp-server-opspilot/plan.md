# Plano técnico — Servidor MCP de OpsPilot

Origem: [spec](./spec.md). Referência: [constituição](../constitution.md).

Status: plano executado após /speckit.implement; identidade opspilot/1.0.0 confirmada no exemplo do usuário. SDK 1.32.2 instalado e validado com Zod existente. As propostas e pendências de nome abaixo preservam o histórico da fase de planejamento e foram resolvidas pelo pedido de implementação. Evidências atuais em [tarefas](./tasks.md).

## 1. Arquitetura e arquivos

Fluxo: cliente MCP → adaptador SDK → handlers existentes → OpsService → OpsStore. O adaptador não faz SQL, não redefine regras nem inicia o servidor HTTP. createOpsApplication permanece a composição operacional; o mesmo arquivo SQLite é usado quando CLI/HTTP/MCP recebem o mesmo OPSPILOT_DB/cwd, com conexões independentes por processo.

| Arquivo relativo à raiz | Mudança planejada |
| --- | --- |
| package.json | Adicionar @modelcontextprotocol/sdk na versão exata 1.32.2 e script mcp = "tsx src/mcp/server.ts". |
| package-lock.json | Registrar resolução da dependência e transitivas durante instalação autorizada na implementação. |
| src/mcp/service.ts | Exportar fábrica createOpsMcpService, compor aplicação/store, criar McpServer, registrar allowlist das três tools e expor fechamento idempotente. |
| src/mcp/server.ts | Entrypoint stdio; conectar StdioServerTransport, tratar fim da sessão/sinais/falhas e enviar diagnósticos apenas ao stderr. |
| src/mcp/service.test.ts | Contratos com Client e InMemoryTransport, SQLite :memory: e schemas compartilhados. |
| src/integration/mcp.test.ts | Iniciar processo real, fazer handshake, listTools/callTool, auditar stdout e testar encerramento/persistência em arquivo temporário. |
| README.md | Instruções de execução silenciosa, ambiente e limites da integração. |

Não alterar os schemas operacionais para duplicar requisitos no MCP. Se for necessária adaptação de typing, manter referências e validação original; não usar casts para esconder uma incompatibilidade real do SDK.

Documentos complementares: [pesquisa](./research.md), [modelo](./data-model.md), [contratos](./contracts/README.md), [guia](./quickstart.md).

### SDK escolhido

Proposta: @modelcontextprotocol/sdk 1.32.2, linha do pacote explicitamente solicitado. O manifesto consultado dessa linha identifica essa versão, Node >=18 e suporte a Zod ^3.25 ou ^4.0; o projeto usa Node.js 22 e Zod 4.6.7. Imports previstos: server/mcp.js, server/stdio.js, client/index.js, client/stdio.js e inMemory.js sob esse pacote.

Confirmar a versão disponível, resolução e tipos na implementação; não trocar silenciosamente para os pacotes separados da linha 2. O SDK pode trazer dependências HTTP transitivas, mas esta aplicação usará exclusivamente stdio, sem instanciar Express ou novo servidor HTTP. Não instalar SDK, dotenv ou frameworks adicionais durante esta fase documental.

### Composição e fonte única

createOpsMcpService recebe opções de store/path compatíveis com a composição existente. Cria uma aplicação operacional e um McpServer com o nome confirmado e versão de identidade alinhada à versão da aplicação (atualmente 1.0.0). Registrar explicitamente apenas list_alerts, open_incident e resolve_incident; não iterar todo o registro para exposição automática.

Para cada nome permitido, obter description, inputSchema e execute do mesmo objeto do registro local. Passar o ZodObject completo a registerTool: o SDK consultado aceita schema completo, evitando reconstruir um objeto de campos que perca strictObject ou defaults. O callback aguarda execute e converte somente o envelope de transporte. As validações do SDK e service usam o mesmo contrato, com transformações idempotentes já existentes.

Construir a fábrica sem conectar stdin/stdout nem instalar signal handlers ao importar o módulo. Ela devolve server e close, este último fecha SDK/transporte e store exatamente uma vez, inclusive quando chamado após falha ou encerramento já iniciado. Opções de store injetada seguem a propriedade atual da composição: seu close também libera essa store; cada teste injeta uma instância própria.

## 2. Modelo de dados e schemas

| Tool | Fonte compartilhada do schema | Entrada |
| --- | --- | --- |
| list_alerts | listAlertsInputSchema em src/service/ops-service.ts, referenciado pelo registro | status opcional firing/resolved/all, default firing. |
| open_incident | openIncidentSchema em src/domain/incident.ts | title, service_id, severity sev1/sev2/sev3 obrigatórios. |
| resolve_incident | resolveIncidentInputSchema em src/service/ops-service.ts | id obrigatório; summary string/null opcional. |

JSON Schema de descoberta deve ser gerado pelo SDK a partir dessas referências, nunca redigido manualmente. Testar equivalência sem depender da ordenação das propriedades ou do texto exato de mensagens internas do SDK. Cobrir campos obrigatórios, enum, default, descrições, nulabilidade, trim e rejeição de campo extra.

Não criar tabelas, migrações, modelos ou schemas alternativos. A serialização de sucesso mantém os dados já retornados: array de alertas ou objeto de incidente. Mais detalhes no [modelo](./data-model.md).

## 3. Contratos MCP e erros

Descoberta e inicialização são implementadas pelo SDK. Identidade proposta: name opspilot, version 1.0.0; recursos adicionais como prompts/resources não serão registrados. O cliente usa initialize e tools/list pelos helpers do SDK, sem protocolo JSON-RPC escrito à mão.

Sucesso de tool: content com um item text contendo JSON.stringify do resultado operacional, sem prefixo de debug, sem alteração de dados e sem isError true. A lista continua um array nesse texto; não criar outputSchema ou structuredContent com envelope novo sem necessidade, pois não existe contrato compartilhado de saída MCP específico.

Erros previsíveis do handler (ValidationError, IncidentNotFoundError, ServiceNotFoundError e OpsStorageError) tornam-se CallToolResult com isError true e content textual contendo erro com code/message e, quando pertinente, details de validação. Não importar a tradução HTTP para o adaptador MCP. Erro inesperado recebe mensagem pública genérica, sem stack ou SQL. Diagnóstico opcional vai ao stderr.

Parâmetros rejeitados antes do handler e tool desconhecida são tratados pelo SDK como erro de chamada/protocolo conforme seu contrato. Testes devem aceitar a forma prevista pela versão instalada, mas exigir que a sessão continue funcional e não haja mensagem falsa de sucesso. Separar erro de negócio do handler de falha no transporte.

Ver [contratos completos](./contracts/README.md).

## 4. Entrypoint, stdout e ciclo de vida

1. src/mcp/server.ts usa a guarda isEntrypoint existente. No início, lê somente ambiente já presente e cria a composição; OPSPILOT_DB é tratado pela store existente antes da abertura do arquivo. Não ler .env.
2. Criar StdioServerTransport e conectar o McpServer. Não chamar src/index.ts, CLI, benchmark ou exemplos, que têm outras responsabilidades.
3. Não usar console.log nem process.stdout.write em nenhum caminho da aplicação MCP. O SDK é o único escritor do stdout. Erros de inicialização são mensagens curtas via stderr e saída não zero, sem stack pública ou banner de sucesso.
4. Encadear hooks de fechamento do SDK/transport em vez de sobrescrever handlers internos cegamente. Tratar fim da sessão, EOF de stdin e SIGINT/SIGTERM chamando um único fechamento idempotente, sem recursão entre onclose e close.
5. Remover handlers instalados pelo entrypoint ao encerrar; fechar conexão em falha de connect ou registro parcial. Evitar process.exit prematuro que trunque uma mensagem do protocolo. Após liberar recursos, deixar o processo terminar ou definir exitCode apropriado.

O script solicitado permanece mcp = "tsx src/mcp/server.ts". Quando um cliente usar npm, a execução deve ser npm run --silent mcp para suprimir banners do próprio npm. Execução direta com node --import tsx src/mcp/server.ts é equivalente para testes/clientes. O cliente deve configurar cwd e ambiente; caminhos relativos ao banco continuam ancorados no cwd.

Não abrir MCP HTTP, realizar fetch externo, instalar cliente ou conectar automaticamente um aplicativo. O processo pode ficar aguardando entrada normalmente; ausência de uma mensagem no terminal é esperada para stdio.

## 5. Decisões e trade-offs

| Tema | Decisão e consequência |
| --- | --- |
| Nome | opspilot proposto; confirmação pendente antes de implementar identidade final. |
| SDK | 1.32.2 proposto, fixado no manifesto/lock após verificação; Zod existente reaproveitado. |
| Schema inteiro | Preserva validação estrita/defaults sem cópia manual de campos. |
| Exposição explícita | Allowlist de três tools evita publicar mutações futuras por acidente. |
| Envelope de texto JSON | Pequeno adaptador, preserva arrays/objetos originais e compatibilidade MCP sem schema de saída duplicado. |
| Store por processo | Mesma interface e mesmo banco em arquivo, mas sem compartilhar objeto ou banco :memory: entre processos. |
| Testes em memória + stdio | Isolamento rápido para contratos e teste real para lifecycle/pureza de stdout. |
| stdout silencioso | Requer auditar imports e executar npm com --silent; stderr admite diagnósticos/warnings do runtime. |
| Falhas | Resposta MCP de erro mantém a sessão; falha de inicialização encerra com stderr/exitCode não zero. |

Pendências humanas: confirmar nome e revisar envelopes/ciclo de vida antes da fase de implementação. Não considerar o pedido de planejamento como autorização de instalação ou conclusão automática das revisões.

## 6. Estratégia de testes node:test

### Serviço com transportes em memória

Usar Client do SDK e InMemoryTransport.createLinkedPair. Conectar cliente/servidor com a ordem adequada, completar handshake e chamar listTools. Injetar SqliteOpsStore(:memory:) por teste e fechar ambas as pontas em teardown.

Validar exatamente três nomes, descrições iguais às locais e sem check_provider_status/list_services/list_incidents. Comparar schemas gerados a partir da mesma fonte, verificando default firing, enums, required, descrições e summary opcional/anulável. Testar list_alerts omitido/firing/resolved/all, abertura e resolução com resumo/sem resumo/repetida. Testar serviço e incidente inexistentes, campos extras e tipos/enum inválidos; após o erro, listTools e chamada válida devem continuar funcionando.

### Processo stdio real

Iniciar src/mcp/server.ts com StdioClientTransport e runtime do processo atual, sem npm por padrão; usar caminho absoluto da entrada, cwd explícito e OPSPILOT_DB=:memory:. Não reutilizar banco real do usuário. Concluir handshake/listTools/callTool, capturar stderr separado e observar o stdout por um único leitor/tee de transporte que encaminhe as mensagens sem duplicar consumo.

Validar que cada frame/linha completa recebida no stdout é mensagem JSON-RPC MCP válida e não há banners, console.log ou textos de diagnóstico. Não exigir quantidade fixa de linhas: o SDK pode emitir notificações válidas. Teste complementar deve verificar o lançamento via npm --silent sem rede, considerando npm.cmd no Windows sem compor comandos destrutivos ou interpretar entrada não confiável pelo shell.

Com arquivo temporário exclusivo, abrir/resolver via processo MCP, fechar o cliente/processo e reabrir a store existente para comprovar persistência. Testar falha de inicialização com caminho inválido: stderr legível, stdout vazio e processo encerrado. Testar EOF/fechamento e prazo de término, com limpeza de último recurso somente no processo criado pelo próprio teste, sem sleeps fixos ou espera indefinida.

### Regressão e evidências

Executar npm test e npm run typecheck; validar novos exemplos se forem criados e registrar limitações pré-existentes da checagem conjunta de exemplos (a feature 004 registrou erro no exemplo 002). Não alterar outra feature ou excluir arquivos apenas para ocultar falhas. Auditar o grafo de imports do MCP para stdout e garantir ausência de rede pública.

Rastreabilidade: CA-1 a CA-3 cobertos por handshake/listTools/schema; CA-4 a CA-8 por chamadas, erros e arquivo temporário; CA-9 por teste stdio/lançamento silencioso; CA-10 por ambiente isolado; CA-11 por encerramento/falha; CA-12 por regressão e isolamento.

Nenhum teste foi executado nesta fase de planejamento.
