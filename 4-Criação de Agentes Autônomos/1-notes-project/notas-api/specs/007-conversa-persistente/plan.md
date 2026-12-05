# Plano — Conversa persistente

Data: 2026-10-26.
Status: plano executado após solicitação explícita /speckit.implement. Revisões humanas permanecem pendentes.

## Resultado e ajustes autorizados na implementação

Implementado em 2026-10-26. A referência anexada pelo usuário definiu ChatStrategy.run({ message, history }) e metrics.historyMessages; estes substituem ChatResponder/ChatContext e métrica no topo descritos no planejamento original abaixo. Interfaces estão em src/service/chat-contracts.ts; composeMessages monta histórico + atual sem duplicação. instructions não é necessário porque não existem instruções de sistema atuais.

130 testes passaram e npm run typecheck passou em Node 24.16.0. A execução fora do sandbox funcionou após falha helper_unknown_error no sandbox. Node 22 não está disponível localmente. Contratos e guia refletem a API entregue; detalhes do roteiro original a seguir ficam preservados como histórico, sujeitos a estes ajustes.


Referências: [spec](./spec.md), [pesquisa](./research.md), [modelo](./data-model.md), [contratos](./contracts/README.md), [guia](./quickstart.md), [tarefas](./tasks.md), [checklist](./checklists/requirements.md), [constituição](../constitution.md).

## Objetivo e contexto confirmado

Entregar RF-1 a RF-12 sem adicionar dependências: Node.js 22, TypeScript ESM strict, Zod, SQLite nativo, node:http e node:test via tsx. A raiz atual contém o package.json; o diretório 1-notas-api citado nas instruções não existe como subpasta desta cópia.

O chat existente é OpsChat, síncrono e determinístico. createOpsApplication compõe ferramentas operacionais; startApplication cria o chat e fecha operações no evento close. Não existe cliente de modelo, prompt de sistema ou infraestrutura de métricas. Não será acrescentada integração real com IA.

## Arquitetura proposta

Fluxo HTTP → ConversationChat → ConversationStore, com ChatResponder injetado em ConversationChat. A borda HTTP conhece um contrato estrutural ChatHandler, em vez da classe concreta OpsChat.

- Domínio: novo módulo conversation.ts com tipos, schemas e erros de conversa, sem I/O.
- Store: conversation-store.ts com interface; sqlite-conversation-store.ts com implementação e conversation-schema.ts com DDL idempotente.
- Serviço: conversation-chat.ts para orquestrar turnos e compor contexto; local-chat-responder.ts para adaptar OpsChat sem reexecutar mensagens antigas.
- Composição: novo chat-application.ts para criar ConversationStore, adaptador padrão e ConversationChat usando as ferramentas de createOpsApplication. startApplication injeta o resultado no servidor.
- HTTP: chat-routes.ts passa a aguardar respond e server.ts recebe ChatHandler; errors.ts traduz o erro de conversa inexistente e falhas de armazenamento.
- Testes: Store SQLite, serviço com fake, integração HTTP e ciclo de vida.

Os nomes acima são propostas de arquivos, ainda inexistentes. O código atual de OpsChat e seus testes diretos continuam utilizáveis. Seu contrato de comando local não recebe conversationId; ConversationChat é responsável por validar o corpo HTTP e passar somente a mensagem atual ao adaptador.

## Persistência e ciclo de vida

SqliteConversationStore usa conexão própria no mesmo arquivo de operações, respeitando o caminho resolvido na composição: opsPath explícito, senão OPSPILOT_DB, senão ./data/opspilot.db. O caminho deve ser resolvido uma única vez na entrada HTTP e passado às duas composições.

Em :memory:, as conexões de operações e conversa são bancos distintos; isso é intencional, pois não há relacionamento entre suas tabelas. Todos os métodos de uma instância de ConversationStore usam sua mesma conexão, preservando a conversa durante o teste. Evitar abrir uma conexão a cada chamada.

Criar conversations e messages e índice de consulta sem alterar ou popular tabelas operacionais. Foreign keys ativas por conexão, prepared statements para valores e CHECK de papéis. Não migrar dados anteriores nem inventar histórico de chats antigos.

ChatApplication fecha apenas a Store que criou; uma Store injetada pertence ao chamador. Fechamento próprio é idempotente. startApplication fecha recursos próprios em falha de inicialização e após fechamento do servidor; usar try/finally para tentar ambos os fechamentos mesmo se um falhar. A criação do servidor deve estar dentro do bloco protegido. MCP e CLI continuam usando a composição operacional existente.

## Algoritmo do turno

1. Validar strictObject com message e conversationId opcional, antes de qualquer efeito.
2. Criar conversa se ID ausente; caso presente, lastMessages confirma existência e retorna histórico, ou lança ConversationNotFoundError. Conversa existente vazia retorna [].
3. Recuperar até 12 mensagens anteriores da mesma conversa. Converter para cópias de role/content, preservando ordem.
4. Compor ChatContext com instructions vazio (não existem instruções de sistema hoje) e messages = histórico + usuário atual. Fazer a contagem antes da chamada; não confiar em métricas devolvidas pelo respondedor.
5. Aguardar ChatResponder.respond(context), admitindo resultado síncrono ou Promise. Validar a estrutura mínima da resposta antes de persistir.
6. Chamar append uma única vez com a tupla user/assistant. A Store abre BEGIN IMMEDIATE, insere ambas, COMMIT; qualquer falha após BEGIN causa ROLLBACK.
7. Devolver campos da resposta original acrescidos de conversationId e historyMessages.

Não manter transação aberta durante await. Turnos simultâneos na mesma conversa não têm serialização prometida nesta feature. Erro do respondedor não grava mensagens; uma conversa recém-criada pode permanecer vazia. Falha de persistência pode ocorrer após efeito de ferramenta já confirmado, conforme limitação expressa da spec.

## Adaptação do modo local

LocalChatResponder recebe o contexto completo, mas encaminha somente seu último item user a OpsChat.respond({ message }). O histórico fica disponível na interface de composição e é comprovado pelo fake; o interpretador local não ganha resolução semântica de referências.

Preservar answer, action, data, mode local e guardrails existentes. Atualizar a ajuda local que hoje afirma não lembrar mensagens: explicar que há histórico persistido, mas o modo local executa comandos explícitos. Não extrair e executar comandos antigos.

## Validação planejada

| Camada | Evidência | Aceite |
| --- | --- | --- |
| Domínio/HTTP | UUID inválido, null, vazio, extra, mensagem inválida; ausência válida | CA-1, CA-6 |
| SQLite :memory: | create, vazio versus ausente, ordem, limite, isolamento, constraints e rollback | CA-3 a CA-6, CA-8 |
| Serviço + fake | contexto capturado, 0/2/12, mensagem atual única, falha síncrona/assíncrona | CA-1 a CA-4, CA-8, CA-9 |
| HTTP + fake | campos anteriores, ID estável, status 400/404/500, Promise aguardada | CA-1, CA-2, CA-6, CA-8 |
| Integração local | histórico de abertura não abre outro incidente ao listar | CA-9 |
| Arquivo temporário | reabertura, coexistência com operações, esquema idempotente | CA-7 |
| Ciclo de vida | close idempotente, falha de startup, Store injetada não fechada | RF-7, RF-12 |
| Regressão | npm test e npm run typecheck | CA-10 |

Para provar rollback real, inserir em teste um trigger que falha no INSERT de assistant usando DatabaseSync injetado na Store SQLite. A primeira inserção user deve ser revertida. Esse mecanismo é somente de teste, sem endpoint ou opção HTTP.

## Sequência de entrega para a fase de tarefas

Contratos e domínio → Store SQLite e testes → orquestração e fake → adaptador local → composição e HTTP → integração, documentação e regressão. Esta sequência não é uma lista de tarefas aprovada; a decomposição será feita na próxima fase.

## Verificação da constituição

Camadas, validação Zod, erros de domínio, SQL parametrizado, persistência SQLite, testes isolados e preservação de operações existentes contemplados. A revisão humana não foi marcada automaticamente. Nenhum código de aplicação, banco pessoal, segredo ou .env foi alterado nesta fase.

## Pendências e limites

- Revisões humanas da spec e deste plano não estão registradas; a solicitação de planejamento foi registrada sem marcar aprovação.
- Confirmar a versão efetiva do runtime e executar testes na implementação; o terminal desta sessão falhou ao iniciar com helper_unknown_error, antes de executar o comando.
- Registro original do planejamento: não há bloqueio de design restante: contratos estão definidos nos documentos associados. Compatibilidade com consumidores que exigem igualdade exata do JSON deverá ser ajustada nos testes da implementação.
- Não criar example.ts nesta fase: dependeria de APIs ainda inexistentes. O guia contém exemplos documentais identificados como futuros.
