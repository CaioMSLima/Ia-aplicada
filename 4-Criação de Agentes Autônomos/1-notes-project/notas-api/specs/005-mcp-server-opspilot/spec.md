# Especificação 005 — Servidor MCP de OpsPilot

Status: implementação solicitada por /speckit.implement. O exemplo enviado pelo usuário confirma name opspilot e version 1.0.0. Implementação e evidências estão em [tarefas](./tasks.md); revisão humana final permanece pendente. As propostas abaixo preservam o histórico da especificação anterior à confirmação.

Referências: [constituição](../constitution.md), [operações existentes](../003-persistencia-operacoes-sqlite/spec.md).

## 1. Contexto/problema

As operações de OpsPilot já estão disponíveis em um registro local de tools, na CLI e parcialmente no chat. Um cliente MCP precisa descobrir e executar essas operações por um protocolo padronizado, sem duplicar regras de negócio, schemas de entrada ou persistência.

O servidor MCP deve oferecer transporte stdio e expor somente list_alerts, open_incident e resolve_incident, reutilizando o mesmo contrato OpsStore, a composição operacional e os schemas Zod das tools existentes. Compartilhar o código e o arquivo SQLite configurado não significa compartilhar um objeto em memória entre processos; cada processo mantém sua conexão com o mesmo banco quando usa o mesmo caminho.

No stdio, stdout é o canal do protocolo. Uma mensagem de debug, banner ou console.log pode corromper a comunicação. Diagnósticos devem ir exclusivamente para stderr.

## 2. User Stories

- Como usuário de um cliente MCP, quero listar as tools de OpsPilot disponíveis, para descobrir seus nomes, descrições e parâmetros.
- Como operador via cliente MCP, quero consultar alertas, abrir e resolver incidentes, para usar as mesmas operações e persistência da CLI sem reimplementar regras.
- Como desenvolvedor, quero uma única fonte de schemas e handlers operacionais, para evitar diferenças entre o registro local e o MCP.
- Como integrador, quero comunicação stdio sem mensagens estranhas no stdout, para que o cliente consiga inicializar e interpretar o protocolo corretamente.
- Como desenvolvedor, quero iniciar o servidor em um teste e listar suas tools, para validar o protocolo real sem depender de modelo de IA ou serviço externo.

## 3. Requisitos funcionais

- **RF-1:** Disponibilizar um servidor MCP com @modelcontextprotocol/sdk e transporte stdio. O nome anunciado proposto é opspilot; o nome definitivo deve ser confirmado antes da implementação. A inicialização deve informar identidade/versão compatíveis com o SDK escolhido no planejamento.
- **RF-2:** Expor exatamente as tools list_alerts, open_incident e resolve_incident. Não expor automaticamente todo o registro local, incluindo tools futuras, consultas de provedores externos ou operações de tarefas.
- **RF-3:** A descoberta MCP de tools deve apresentar os mesmos nomes, descrições e restrições de entrada das respectivas tools locais, incluindo enums, campos obrigatórios, defaults e descrições dos campos aplicáveis.
- **RF-4:** Reutilizar os schemas Zod já existentes como única fonte de verdade. Não criar cópias manuais de campos, enums, defaults ou JSON Schemas para o MCP. Eventual adaptação exigida pelo SDK deve derivar dos schemas compartilhados e preservar seu significado.
- **RF-5:** Executar os mesmos handlers/services que usam OpsStore, respeitando o fluxo entrada MCP → service → store. Não incluir SQL nem regras de abertura/resolução dentro do adaptador MCP e não introduzir uma segunda implementação de persistência.
- **RF-6:** list_alerts deve manter o contrato atual: filtro status opcional firing/resolved/all, padrão firing, e retorno dos alertas correspondentes. open_incident deve preservar title, service_id, severity sev1/sev2/sev3 e retorno do incidente criado. resolve_incident deve preservar id e summary opcional/anulável, com resolução idempotente conforme o contrato operacional vigente.
- **RF-7:** Abrir/resolver incidentes por MCP deve persistir no SQLite selecionado por OPSPILOT_DB ou pelo padrão ./data/opspilot.db. O caminho relativo é resolvido pelo diretório de execução, como nas operações existentes. Em testes, permitir :memory: ou arquivo temporário isolado. Nenhuma confirmação de sucesso deve preceder a gravação.
- **RF-8:** Responder às chamadas no formato de resultado de tool do SDK MCP, preservando os dados de domínio. Entrada inválida e erro previsível devem produzir resposta de erro MCP apropriada e legível, sem log bruto no stdout, mensagem falsa de sucesso ou queda do servidor. Falhas de protocolo devem seguir o mecanismo do SDK.
- **RF-9 — Regra crítica de stdout:** Não usar console.log no servidor, em seu ponto de entrada ou nos caminhos de código executados por ele. Somente o transporte MCP pode escrever no stdout. Diagnósticos, mensagens de inicialização e erros locais devem ser enviados ao stderr. Importar a composição não deve disparar exemplos, CLI ou logs de outras entradas.
- **RF-10:** Fornecer o script npm mcp com valor tsx src/mcp/server.ts. Para clientes que iniciem o processo via npm, documentar npm run --silent mcp ou execução direta equivalente para impedir que banners do npm contaminem o stdout. Executar o script pode manter o processo aguardando mensagens no stdin; isso não deve ser apresentado como falha.
- **RF-11:** Compor o servidor reutilizável em src/mcp/service.ts e fornecer src/mcp/server.ts como entrada executada pelo script solicitado. Não abrir o servidor HTTP existente nem fazer consultas de rede externas para inicializar, listar ou executar as três tools.
- **RF-12:** Usar variáveis de ambiente já presentes no processo antes de criar a store, especialmente OPSPILOT_DB. Não exigir nova chave, segredo, carregador de .env ou leitura de arquivos .env. Documentar como o cliente passa ambiente e diretório de execução; só revisar o script de ambiente se houver uma necessidade concreta adicional.
- **RF-13:** Encerrar o transporte, a conexão SQLite e o processo de forma controlada ao fechar a sessão/servidor ou falhar na inicialização. Testes devem conseguir finalizar o processo sem deixá-lo ativo indefinidamente ou com conexões abertas.
- **RF-14:** Incluir teste que inicie o servidor e complete a inicialização MCP com cliente do SDK, invoque listTools e valide exatamente as três tools, suas descrições e schemas. Exercitar o stdio real em processo isolado para verificar que stdout contém somente mensagens do protocolo. A suíte não deve depender de modelo de IA, credenciais ou rede pública.
- **RF-15:** Cobrir a reutilização dos contratos com chamadas MCP de list_alerts e do ciclo abrir/resolver incidente, incluindo entrada inválida e erros de domínio. Confirmar que ferramentas locais existentes continuam passando nos testes/typecheck e que schema compartilhado não diverge da descoberta MCP.

### Restrições técnicas explícitas do pedido

Pacote @modelcontextprotocol/sdk, transporte stdio (corrigindo "srdio"), composição em src/mcp/service.ts, entrada em src/mcp/server.ts e script mcp = "tsx src/mcp/server.ts". A presença dos dois arquivos concilia o caminho inicialmente mencionado com o comando solicitado, sem criar duas entradas concorrentes.

Os schemas atuais são definidos em módulos de domínio/service e referenciados pelo registro src/agents/tools.ts. "Mesmos schemas das tools" significa reutilizar essas referências existentes, não deslocar ou duplicar definições apenas para o MCP.

## 4. Critérios de aceite em EARS

- **CA-1 (RF-1, RF-10, RF-11):** Quando um cliente iniciar o ponto de entrada MCP, o servidor deve completar o handshake stdio e anunciar o nome confirmado sem iniciar o servidor HTTP.
- **CA-2 (RF-2, RF-3, RF-14):** Quando o cliente chamar listTools, o servidor deve retornar exatamente list_alerts, open_incident e resolve_incident, cada uma com descrição e schema de entrada compatível com o registro local.
- **CA-3 (RF-3, RF-4, RF-6):** Quando os schemas descobertos forem inspecionados, o filtro de alertas deve oferecer firing/resolved/all com padrão firing, a abertura deve exigir title/service_id/severity com o enum existente, e a resolução deve exigir id e aceitar summary opcional/anulável, sem cópia manual de regras.
- **CA-4 (RF-5, RF-6):** Quando list_alerts for chamada sem filtro, o resultado deve conter somente alertas firing; quando status for all ou resolved, deve preservar o comportamento das tools locais.
- **CA-5 (RF-5 a RF-8):** Quando open_incident receber entrada válida para serviço existente, o servidor deve criar o incidente pela composição compartilhada e devolver os campos persistidos em um resultado MCP de sucesso.
- **CA-6 (RF-5 a RF-8):** Quando resolve_incident receber o ID de um incidente aberto e resumo válido ou omitido, o servidor deve retornar sua resolução persistida; quando a chamada for repetida, deve preservar a primeira resolução conforme as regras atuais.
- **CA-7 (RF-7):** Quando o servidor for reiniciado usando o mesmo arquivo SQLite temporário após mutação confirmada, o estado criado/resolvido por MCP deve permanecer recuperável pela store operacional existente.
- **CA-8 (RF-8):** Quando uma chamada contiver entrada inválida ou incidente/serviço inexistente, o servidor deve retornar erro MCP adequado sem mensagem de sucesso e continuar respondendo à descoberta e a chamadas válidas posteriores.
- **CA-9 (RF-9, RF-10, RF-14):** Quando o processo iniciar, listar tools, executar uma chamada ou registrar um erro de diagnóstico, todo conteúdo no stdout deve ser mensagem MCP válida; qualquer diagnóstico deve aparecer somente no stderr. Não deve existir console.log no caminho de execução do servidor.
- **CA-10 (RF-7, RF-12):** Quando o cliente configurar OPSPILOT_DB antes de iniciar o processo, o servidor deve usar esse banco; quando não configurar, deve usar o padrão existente, sem leitura de .env ou exigência de segredo.
- **CA-11 (RF-13, RF-14):** Quando o teste encerrar cliente/transporte ou a inicialização falhar, o servidor deve liberar seus recursos e o teste deve terminar sem processo residual ou espera indefinida.
- **CA-12 (RF-14, RF-15):** Quando a suíte do MCP executar, deve usar processos/bancos isolados, validar listTools e contratos das três tools sem rede pública, e manter os testes/typecheck das operações existentes passando.

## 5. Fora de escopo

- Plano técnico, tarefas e implementação antes da revisão desta especificação.
- Transporte HTTP/SSE, hospedagem pública, autenticação remota ou conexão automática a um aplicativo externo.
- Configuração/instalação de clientes MCP na máquina do usuário nesta feature.
- Modelo de IA, estratégia ReAct, escolha de modelo, memória conversacional ou roteamento novo no chat HTTP.
- Novas regras de negócio, schemas duplicados, migrações ou tabelas adicionais.
- Expor outras tools, consultar status de provedores externos, fazer polling ou iniciar monitoramento automático.
- Ler arquivos .env, imprimir diagnóstico em stdout ou alterar o protocolo com banners próprios.

## 6. Questões em aberto e decisões para revisão

- **Q-1 — Nome:** o pedido deixou "Nome do server:" em branco. Proposta opspilot; confirmação solicitada ao usuário. Não registrar aprovação implícita do nome como revisão humana concluída.
- **Q-2 — Caminhos conciliados:** src/mcp/service.ts será a composição reutilizável e src/mcp/server.ts será a entrada do script mcp. Esta divisão atende aos dois caminhos citados no pedido e não altera os contratos de domínio.
- **Q-3 — Ambiente:** a configuração atual de OPSPILOT_DB herdada do processo é suficiente. Não há necessidade identificada de carregar arquivos de ambiente nem alterar o script para esse fim. Se surgir requisito adicional, registrá-lo antes de ampliar a configuração.

### Fonte técnica consultada

[Documentação oficial do SDK TypeScript — servidor](https://github.com/modelcontextprotocol/typescript-sdk/blob/v1.x/docs/server.md) e [cliente](https://github.com/modelcontextprotocol/typescript-sdk/blob/v1.x/docs/client.md), consultadas via Context7. A linha @modelcontextprotocol/sdk com McpServer/stdio foi usada como referência; a versão exata compatível com Node.js/Zod do projeto deverá ser escolhida no planejamento. Não foi instalado pacote nesta fase.
