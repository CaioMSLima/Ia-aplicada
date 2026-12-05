# Pesquisa e decisões — MCP OpsPilot

Referências: [spec](./spec.md), [plano](./plan.md).

## Fontes verificadas em 2026-10-24

Context7 foi usado para a documentação da linha v1.x do SDK solicitado. A documentação pública foi complementada pela leitura do código oficial para confirmar assinatura de schema completo e transportes de teste.

- [Servidor SDK](https://github.com/modelcontextprotocol/typescript-sdk/blob/v1.x/docs/server.md): McpServer, registerTool e transporte stdio.
- [Cliente SDK](https://github.com/modelcontextprotocol/typescript-sdk/blob/v1.x/docs/client.md): Client, StdioClientTransport, listTools e callTool.
- [Implementação McpServer](https://github.com/modelcontextprotocol/typescript-sdk/blob/v1.x/src/server/mcp.ts): registerTool aceita schema completo; isso permite passar os ZodObjects existentes sem reconstruir campos.
- [Manifesto do pacote](https://github.com/modelcontextprotocol/typescript-sdk/blob/v1.x/package.json): versão consultada 1.32.2, Node >=18, Zod ^3.25 ou ^4.0. Propor dependência exata e verificar instalação/tipos na implementação; não confundir nome do pacote com a linha de pacotes separados da versão 2.
- [Transporte em memória](https://github.com/modelcontextprotocol/typescript-sdk/blob/v1.x/src/inMemory.ts): createLinkedPair permite conectar cliente/servidor no mesmo processo para testes de contrato.

## Decisões do projeto

- Reutilizar createOpsApplication/registro e restringir exposição por allowlist explícita de três nomes.
- Compartilhar schemas completos e handlers; não copiar JSON Schema nem mover regra de domínio para o MCP.
- Successo com texto JSON preservando arrays/objetos; erro de handler com isError true e mensagem pública. Sem schema de saída duplicado.
- Factory sem efeitos globais; entrypoint separado com guarda isEntrypoint e fechamento idempotente.
- npm --silent para não introduzir banners no stdout. Ausência de console.log no caminho de execução e auditoria por stdio real.
- Sem dotenv, banco alternativo, novo servidor HTTP, IA ou consulta a provedores externos.

A presença de dependências HTTP transitivas no SDK não autoriza trocar a stack HTTP da aplicação. A linha escolhida é usada somente com stdio.

## Pendências e limites

Atualização após /speckit.implement: o exemplo enviado confirma opspilot/1.0.0. npm confirmou a disponibilidade de @modelcontextprotocol/sdk 1.32.2; o pacote foi instalado com versão exata e lockfile. Schemas Zod completos, Client, InMemoryTransport e stdio foram validados com o pacote instalado. npm audit da instalação informou zero vulnerabilidades. Não foi necessário autorizar scripts adicionais de instalação. Runtime de validação: Node v24.16.0; Node 22 não foi executado nesta máquina.
