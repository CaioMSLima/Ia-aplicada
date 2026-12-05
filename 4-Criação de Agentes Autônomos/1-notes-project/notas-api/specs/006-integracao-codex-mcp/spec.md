# Especificação 006 — Integração do Codex com o MCP OpsPilot

Status: implementação solicitada por /speckit.implement após as fases de plano e tarefas. Configuração local instalada e processo validado; evidências em [tarefas](./tasks.md). O texto abaixo preserva o contexto original da especificação. Revisão humana final e confirmação da carga do arquivo pelo cliente após recarga permanecem pendentes.

Referências: [constituição](../constitution.md), [servidor MCP existente](../005-mcp-server-opspilot/spec.md) e [contratos operacionais MCP](../005-mcp-server-opspilot/contracts/README.md).

## 1. Contexto/problema

O servidor MCP OpsPilot já foi implementado com transporte stdio e três tools. O exemplo apresentado no curso configura o Cursor; o usuário precisa da configuração equivalente para o Codex no Windows, neste projeto.

Esta feature conecta o cliente Codex ao servidor existente. A configuração apenas mostrada na conversa ainda não foi criada: a verificação desta fase confirmou a ausência de .codex/config.toml no projeto. Não é necessário outro servidor, API HTTP ou novo modelo de dados.

## 2. User Stories

- Como usuário do Codex neste projeto, quero descobrir as tools do OpsPilot, para consultar alertas e operar incidentes pela conversa.
- Como desenvolvedor, quero uma configuração limitada ao projeto, para preservar minhas integrações globais e de outros projetos.
- Como operador, quero que o cliente use o SQLite configurado, para recuperar as mesmas operações após reiniciar a sessão.
- Como usuário no Windows, quero instruções de ativação e diagnóstico, para distinguir uma configuração instalada de uma conexão efetivamente disponível.

## 3. Requisitos funcionais

- **RF-1:** Disponibilizar configuração MCP local ao projeto para Codex, em .codex/config.toml, usando o formato TOML documentado oficialmente. Registrar o servidor como opspilot e reutilizar a entrada MCP existente.
- **RF-2:** Iniciar o servidor por stdio com Node e tsx já utilizados no projeto. O cliente deve iniciar o processo sob demanda; não exigir que o usuário mantenha uma segunda execução manual no terminal.
- **RF-3:** Definir o diretório de execução como a raiz deste projeto. A configuração deve funcionar com espaços, acentos e caminhos Windows, localizar as dependências locais e manter a resolução do SQLite previsível. Documentar quais caminhos precisam mudar se a pasta for movida.
- **RF-4:** Configurar OPSPILOT_DB para ./data/opspilot.db no ambiente do servidor, relativo à raiz definida. Permitir substituição documentada por outro arquivo ou :memory: para validação isolada. Não ler .env, adicionar chaves nem imprimir configuração sensível.
- **RF-5:** Preservar configurações MCP existentes, inclusive tabelas não relacionadas caso o arquivo seja criado antes da implementação. Não editar a configuração global do usuário, configurações do Cursor ou configurações de outro cliente.
- **RF-6:** Manter stdout exclusivo do protocolo MCP, usando a entrada existente sem banners de npm ou logs de aplicação. Diagnósticos permanecem em stderr.
- **RF-7:** Após carregar a configuração em um projeto confiável, o Codex deve conseguir inicializar opspilot e descobrir exatamente list_alerts, open_incident e resolve_incident com os contratos existentes. Não duplicar schemas ou expandir a exposição nesta feature.
- **RF-8:** Fornecer instruções para carregar/recarregar a configuração, verificar disponibilidade das tools e diagnosticar Node/dependências ausentes, diretório incorreto, projeto não confiável e falha de startup. Respeitar os mecanismos de confiança e aprovação do cliente, sem aprová-los automaticamente.
- **RF-9:** Validar a configuração e o comando de inicialização com handshake e descoberta em processo isolado, usando SQLite :memory: ou arquivo temporário. Testar pelo menos uma consulta de alertas, sem rede pública, credenciais ou mutações no banco pessoal.
- **RF-10:** Diferenciar evidências: configuração escrita, processo MCP validado e conexão carregada no Codex são estados distintos. Não declarar ativação no cliente sem observar suas tools disponíveis. Se depender de recarga ou ação do usuário, registrar essa etapa como pendente.
- **RF-11:** Manter a documentação coerente com a configuração entregue e preservar os testes e typecheck existentes. Não alterar a semântica das tools: severity permanece sev1/sev2/sev3 e serviços precisam existir no cadastro.

## 4. Critérios de aceite em EARS

- **CA-1 (RF-1, RF-5):** Quando a configuração for entregue, o projeto deve conter uma definição TOML válida de opspilot sem remover outras configurações ou alterar arquivos globais.
- **CA-2 (RF-2, RF-3):** Quando o cliente executar o comando com o diretório configurado, o processo deve completar o handshake e anunciar opspilot/1.0.0, inclusive no caminho Windows com espaços e acentos deste projeto.
- **CA-3 (RF-4):** Quando o processo iniciar com a configuração de uso normal, o banco deve ser ./data/opspilot.db relativo à raiz; quando a validação usar ambiente isolado, não deve gravar no banco pessoal.
- **CA-4 (RF-6):** Quando o cliente inicializar ou consultar as tools, stdout deve conter somente mensagens MCP válidas e os diagnósticos devem permanecer em stderr.
- **CA-5 (RF-7, RF-9):** Quando o cliente de validação chamar listTools, deve descobrir exatamente as três tools existentes; quando chamar list_alerts sem filtro, deve receber o resultado firing conforme o contrato compartilhado.
- **CA-6 (RF-8, RF-10):** Quando for necessária confiança ou recarga do cliente, a documentação deve indicar a ação necessária e o resultado não deve declarar integração ativa antes de observar a disponibilidade das tools no Codex.
- **CA-7 (RF-3, RF-8):** Quando a pasta for movida ou a inicialização falhar, o guia deve permitir identificar os caminhos/configurações relevantes e corrigir o ambiente sem reinstalar ou reimplementar o servidor.
- **CA-8 (RF-9, RF-11):** Quando as validações da feature forem executadas, os testes e typecheck devem passar, sem rede pública ou criação de incidentes no banco pessoal.

## 5. Fora de escopo

- Instalar/atualizar o Codex, Node ou clientes externos.
- Alterar configurações globais, confiança, políticas ou aprovações automaticamente.
- Implementar outro servidor MCP, transporte HTTP/SSE, autenticação ou hospedagem.
- Configurar Cursor, Copilot ou outro cliente com formato próprio.
- Adicionar tools, mudar severidades, cadastrar notification ou criar incidentes de teste no banco pessoal.
- Adicionar IA/ReAct ou memória ao chat HTTP do projeto.
- Executar planejamento, tarefas ou implementação neste pedido de especificação.

## 6. Questões em aberto e decisões

Não há ambiguidade funcional bloqueante: o escopo é a configuração local do projeto apresentada na resposta anterior, agora formalizada para Codex. O cadastro de notification e seu incidente são um pedido separado e permanecem fora desta feature.

Na implementação, verificar a versão/superfície do cliente Codex disponível e se ela carrega a configuração local. A disponibilidade efetiva na sessão atual e eventual recarga ainda não foram verificadas. A revisão humana da especificação permanece pendente.

### Base documental

A [documentação oficial de MCP no Codex](https://developers.openai.com/codex/mcp), consultada nesta conversa em 2026-10-25, documenta configuração TOML por projeto confiável, servidores stdio e os campos command, args, cwd e env. Detalhes de entrega e validação serão definidos no planejamento.
