# Tarefas — Servidor MCP de OpsPilot

Origem: [spec](./spec.md) e [plano](./plan.md).
Complementos: [pesquisa](./research.md), [modelo](./data-model.md), [contratos](./contracts/README.md) e [guia](./quickstart.md).

Status: implementação autorizada por /speckit.implement, com identidade opspilot/1.0.0 confirmada no código enviado pelo usuário. Tarefas implementadas e validadas. Revisão humana final permanece pendente; não houve commit. As dependências e propostas originais abaixo preservam o histórico de preparação.

- [x] 1. Consolidar a identidade MCP antes da implementação.
  Dependência: confirmação do nome proposto opspilot e revisão humana dos artefatos para autorizar a fase de implementação.
  Pronto: spec/plano/contratos registram o nome confirmado e a versão de identidade da aplicação (proposta 1.0.0), preservando a distinção entre identidade do servidor e versão do SDK. Não tratar pedido de tarefas como confirmação automática do nome.

- [x] 2. Instalar e validar a dependência MCP compatível.
  Dependência: tarefa 1 e autorização para implementar.
  Pronto: package.json/package-lock.json registram @modelcontextprotocol/sdk 1.32.2, com resolução de tipos/imports compatível com Zod 4 existente; npm run typecheck e testes anteriores passam. Confirmar disponibilidade da versão antes de instalar e registrar qualquer incompatibilidade, sem migrar silenciosamente para outro pacote/linha ou adicionar Express à composição HTTP. Nenhuma leitura de .env.

- [x] 3. Criar a composição MCP e registrar somente as três tools compartilhadas.
  Dependência: tarefa 2.
  Pronto: src/mcp/service.ts exporta factory sem efeitos globais, usa createOpsApplication e McpServer, registra explicitamente list_alerts/open_incident/resolve_incident e reutiliza description/inputSchema/execute do registro local. Não copiar enums, campos, defaults ou regras. Passar os ZodObjects completos para preservar validação estrita. Teste com Client/InMemoryTransport e SQLite :memory: completa handshake e listTools com exatamente os três nomes (CA-1 a CA-3).

- [x] 4. Implementar envelopes de resultado/erro e validar contratos operacionais.
  Dependência: tarefa 3.
  Pronto: callbacks aguardam handlers existentes e retornam content textual com JSON dos dados, sem novo schema de saída manual. Erros previsíveis do handler usam isError true com code/message; erros inesperados não expõem stack/SQL. Testes MCP cobrem filtros de alertas, defaults, required/enums/descrições, summary opcional/null, trim, campos extras, serviço/incidente ausente, abertura/resolução/repetição e chamada válida após erro. Validação do SDK deve seguir seu contrato sem queda da sessão; nenhuma regra de negócio no adaptador (CA-3 a CA-8).

- [x] 5. Completar o fechamento idempotente e os caminhos de falha da factory.
  Dependência: tarefa 4.
  Pronto: close fecha SDK/transporte/store exatamente uma vez, inclusive em chamada repetida, registro/conexão parcial ou término remoto. Não instalar handlers globais ao importar o serviço. Testes com store/transport controlados comprovam liberação e ausência de recursão entre close/onclose; cada teste usa sua própria store (CA-11).

- [x] 6. Criar o entrypoint stdio e o script npm silencioso para clientes.
  Dependência: tarefa 5.
  Pronto: src/mcp/server.ts usa isEntrypoint, conecta StdioServerTransport, herda OPSPILOT_DB antes de compor e encerra em EOF/fim da sessão/SIGINT/SIGTERM sem truncar mensagens. Falha de startup escreve somente stderr e termina com saída não zero. Script mcp é exatamente tsx src/mcp/server.ts; instrução de cliente usa npm run --silent mcp. Teste de processo inicia entrada direta, completa handshake/listTools e termina sem processo residual. Não iniciar HTTP, fazer fetch externo, ler .env ou usar console.log/process.stdout.write fora do SDK (CA-1, CA-9 a CA-11).

- [x] 7. Validar o stdio real, persistência e isolamento em testes de integração.
  Dependência: tarefa 6.
  Pronto: src/integration/mcp.test.ts usa cliente do SDK, cwd/env explícitos e bancos :memory:/arquivo temporário exclusivos. Auditar mensagens completas de stdout como MCP/JSON-RPC válido, capturando stderr separadamente, sem contagem fixa de notificações. Verificar execução via npm --silent no Windows, chamada de tool, erro seguido de sucesso, encerramento por cliente/EOF e startup inválido com stdout vazio. Abrir/resolver por MCP, encerrar e reabrir a store para confirmar persistência. Limpar somente recursos criados pelo teste, sem sleeps fixos ou rede pública (CA-5 a CA-12).

- [x] 8. Atualizar documentação e concluir a regressão com evidências.
  Dependência: tarefa 7.
  Pronto: README, quickstart, contratos e checklist refletem os comandos reais, identidade, ambiente/cwd, fonte única e uso de stderr. Rodar npm test e npm run typecheck; validar novos exemplos se criados e registrar runtime/resultados/rastreabilidade CA-1 a CA-12. Conferir grafo de imports para stdout indevido. Registrar falhas pré-existentes da checagem conjunta de exemplos sem ocultá-las ou alterar outra feature para passar. Nenhuma configuração automática de cliente externo ou revisão humana final marcada por conta própria.

## Limites e pendências

Nome opspilot confirmado no exemplo de implementação. SDK 1.32.2 disponível no registro, instalado com versão exata e validado. A solicitação /speckit.implement autorizou executar o plano.

Não ampliar a exposição para outras tools, não adicionar transporte HTTP/ReAct/modelo de IA e não criar persistência ou schema alternativo. O cliente MCP será o responsável por iniciar o processo com ambiente e diretório corretos.

## Evidências da implementação — 2026-10-24

- npm test: 117 testes passaram, incluindo 7 novos testes MCP, sem falhas ou testes ignorados.
- npm run typecheck: passou.
- npm exec -- tsc --project specs/tsconfig.json: passou; a pendência histórica de exemplos registrada na feature 004 não se reproduziu. Nenhum arquivo de outra feature foi alterado para essa verificação.
- Node v24.16.0 no Windows. Node 22 não foi executado nesta validação.
- CA-1 a CA-4: handshake, identidade, três tools, schemas, descrições, defaults e filtros em service.test.ts e integração stdio.
- CA-5 a CA-8: abrir/resolver/repetir, trim, entradas inválidas, erros de domínio, sessão disponível e reabertura do arquivo temporário pela store existente.
- CA-9 a CA-11: frames JSON-RPC, captura separada de stderr, npm --silent, EOF, encerramento repetido/remoto e startup inválido. Auditoria de imports sem console.log/process.stdout no caminho MCP.
- CA-12: regressão completa, bancos isolados e sem rede pública nos testes.
- Correções do trecho de referência: import real da store com extensão .js no TypeScript ESM; service_id e severity sev1/sev2/sev3 compartilhados; retorno explícito de content; nenhuma instância global de banco/transporte ao importar a factory.
