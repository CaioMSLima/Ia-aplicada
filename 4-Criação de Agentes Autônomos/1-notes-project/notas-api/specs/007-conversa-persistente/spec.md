# Especificação 007 — Conversa persistente

Data: 2026-10-26.
Status: implementação entregue após /speckit.implement em 2026-10-26. 130 testes e typecheck passaram em Node 24.16.0; validação no Node 22 e revisões humanas permanecem pendentes.

Referências: [constituição](../constitution.md), [persistência SQLite](../003-persistencia-operacoes-sqlite/spec.md), [plano](./plan.md), [tarefas](./tasks.md) e [checklist](./checklists/requirements.md).

## 1. Contexto e objetivo

O POST /chat atual recebe apenas message, responde por um interpretador determinístico em modo local e não mantém histórico. A persistência operacional existente usa SqliteOpsStore; seu esquema ainda não contém messages.

Permitir iniciar e retomar conversas por conversationId, persistindo mensagens e compondo o contexto de cada resposta com até 12 mensagens anteriores da mesma conversa. A inclusão do histórico deve ser observável por historyMessages e verificável sem serviço externo.

Pedido original: “ConversationStore (append/lasMessages/create) + tabela messages como no SquliteOpsStore; /chat: conversationid opcional, devolvido nas respostas; 12 últimas mensagens no prompt via composição; métrica historyMessages; teste: :memory: + fake”.

Normalização adotada: ConversationStore com create, append e lastMessages; SqliteOpsStore como referência existente; conversationId como nome do campo HTTP.

## 2. Histórias de usuário

- **US-1 — Iniciar (P1):** Como cliente, envio uma mensagem sem identificador e recebo uma nova conversa identificada para continuar depois.
- **US-2 — Retomar (P1):** Como cliente, reutilizo conversationId e quero que o respondedor receba o histórico recente dessa conversa, inclusive depois de reiniciar a aplicação com o mesmo banco.
- **US-3 — Contexto limitado e observável (P1):** Como desenvolvedor, quero conferir exatamente quais mensagens foram usadas e quantas entraram no contexto.
- **US-4 — Testar isoladamente (P1):** Como desenvolvedor, quero validar armazenamento e composição com SQLite :memory: e um respondedor fake, sem credenciais ou rede.

## 3. Requisitos funcionais

- **RF-1:** Definir ConversationStore por trás da camada de serviço, com create para criar uma identidade de conversa, append para acrescentar mensagens e lastMessages para recuperar as mais recentes de uma conversa com limite explícito. Assinaturas serão detalhadas no planejamento.
- **RF-2:** Persistir mensagens em tabela messages usando SQLite e as convenções de SqliteOpsStore: inicialização idempotente, consultas parametrizadas, erros de domínio e configuração de banco existente. Cada mensagem deve conter identidade, conversa, papel, conteúdo e ordem estável; os papéis desta feature são user e assistant.
- **RF-3:** Acrescentar conversationId opcional ao corpo de POST /chat, preservando message e os campos atuais de resposta. Toda resposta de sucesso deve devolver conversationId. Ausência cria uma conversa; presença retoma uma existente.
- **RF-4:** Validar entradas externas com Zod. Adotar UUID para identificadores criados pelo servidor: identificador vazio, null ou malformado resulta em 400; UUID válido inexistente resulta em 404, sem criar conversa implicitamente. Validar antes de gravar ou executar operações.
- **RF-5:** Para cada turno concluído com sucesso, persistir a mensagem do usuário e o texto final do assistente, nessa ordem, associados à mesma conversa. Não persistir mensagens de sistema ou transcrições internas de ferramentas nesta feature.
- **RF-6:** Compor o contexto como instruções existentes, até 12 mensagens anteriores persistidas em ordem cronológica e a mensagem atual do usuário exatamente uma vez. Selecionar as 12 mais recentes antes do turno; não contar instruções nem mensagem atual nesse limite. Não apagar mensagens antigas ao limitar o contexto.
- **RF-7:** Injetar ConversationStore e o respondedor pela composição da aplicação. Separar recuperação de histórico e montagem de contexto da persistência e da borda HTTP; permitir que um fake capture o contexto e produza resposta determinística.
- **RF-8:** Acrescentar metrics.historyMessages à resposta de sucesso como métrica inteira entre 0 e 12, representando somente as mensagens anteriores efetivamente fornecidas ao respondedor. Primeiro turno retorna 0; segundo turno bem-sucedido da mesma conversa retorna 2.
- **RF-9:** Isolar conversas: armazenamento, consulta e contexto de uma conversa não devem incluir mensagens de outra. Ordenação deve ser determinística mesmo com timestamps iguais.
- **RF-10:** Se a geração falhar, não persistir uma resposta inventada nem um par parcial de mensagens. Se a gravação do turno falhar, não retornar sucesso. Persistência do par deve ser atômica; a criação de uma conversa vazia pode sobreviver a um turno malsucedido. Retries não têm garantia de idempotência nesta feature.
- **RF-11:** Manter os comportamentos operacionais e guardrails do modo local; o histórico não autoriza executar novamente ferramentas de turnos anteriores. Não introduzir provedor real de LLM ou exigir credenciais para entregar a composição.
- **RF-12:** Cobrir nova lógica com testes: Store SQLite isolado em :memory: por teste e fake injetado para observar contexto, métricas, isolamento e erros. Preservar testes existentes e typecheck.

## 4. Critérios de aceite

- **CA-1 (RF-1, RF-3, RF-5):** Quando POST /chat receber apenas uma message válida, deve retornar 200, os campos anteriores, um conversationId novo e historyMessages igual a 0; a conversa deve conter user e assistant nessa ordem.
- **CA-2 (RF-3, RF-6, RF-8):** Quando um segundo turno usar esse identificador, o fake deve receber as duas mensagens anteriores e a atual exatamente uma vez, e a resposta deve manter o identificador com historyMessages igual a 2.
- **CA-3 (RF-6, RF-8):** Quando houver 16 mensagens anteriores, o fake deve receber apenas as últimas 12 na ordem original, mais a atual; historyMessages deve ser 12 e todas as mensagens antigas devem continuar armazenadas.
- **CA-4 (RF-9):** Quando duas conversas forem intercaladas, cada resposta e contexto devem conter somente o histórico da respectiva conversa.
- **CA-5 (RF-2, RF-9):** Quando mensagens tiverem o mesmo timestamp, lastMessages deve manter a ordem de inclusão e aplicar o limite antes de devolver a sequência cronológica.
- **CA-6 (RF-4):** Quando o identificador for inválido, deve retornar 400; quando for UUID inexistente, 404; em ambos os casos não deve chamar o respondedor, gravar mensagens ou executar ferramentas.
- **CA-7 (RF-2):** Quando a aplicação reabrir o mesmo arquivo SQLite temporário, deve recuperar a conversa anterior; quando inicializar o esquema novamente, deve preservar mensagens e dados operacionais. Esse teste complementar de reabertura usa diretório temporário isolado, pois :memory: não sobrevive ao fechamento.
- **CA-8 (RF-10):** Quando o fake lançar erro, nenhuma mensagem do turno deve ser acrescentada. Quando a gravação do par falhar, deve haver rollback e resposta de erro conforme a tradução de erros da borda.
- **CA-9 (RF-7, RF-11, RF-12):** Quando os testes de composição forem executados, devem capturar o contexto sem rede, chaves ou LLM real e comprovar que uma mensagem histórica não reexecuta uma operação.
- **CA-10 (RF-12):** Quando a implementação for validada, a suíte de testes e o typecheck do projeto devem passar.

## 5. Entidades e invariantes

- **Conversa:** identificador estável criado pelo servidor; pode existir sem mensagens após falha do primeiro turno.
- **Mensagem:** identificador, conversationId, papel user/assistant, conteúdo e informação de ordenação estável.
- **Contexto do turno:** instruções, janela de histórico e mensagem atual; mensagens históricas preservam seus papéis.
- **historyMessages:** contagem por resposta; não é o total de registros nem o número de turnos.

## 6. Escopo excluído

Autenticação/multitenancy, interface visual, listagem e exclusão de conversas, busca, resumos, embeddings, streaming, provedor real de IA, mudanças em MCP e persistência JSON, idempotência de requisições e garantia de serialização de turnos simultâneos na mesma conversa. O contrato inicial pressupõe turnos sequenciais por conversa.

## 7. Premissas, lacunas e decisões para revisão

1. O código atual não possui prompt nem cliente de modelo. Nesta especificação, prompt significa contexto estruturado entregue a um respondedor injetável; o planejamento deve definir a adaptação do modo local sem afirmar que ele ganhou compreensão semântica do histórico.
2. Adotar lastMessages para corrigir lasMessages e conversationId em camelCase. São decisões propostas, sujeitas à revisão humana.
3. Inicialmente historyMessages foi proposto no primeiro nível. A referência enviada com /speckit.implement substituiu essa decisão: usar metrics.historyMessages, preservando as demais métricas da estratégia.
4. O planejamento deve definir representação da identidade da conversa, esquema físico, migração aditiva, assinaturas, fechamento de recursos e tradução dos novos erros.
5. A atomicidade exigida cobre o par de mensagens. Não promete desfazer operações externas já realizadas por ferramentas se ocorrer falha posterior de persistência.
6. Nenhuma aprovação humana foi inferida deste pedido de especificação. Avançar de fase requer revisão conforme a constituição.

## 8. Estado das fases

- Especificação e checklist preparados neste pedido.
- Revisão humana da especificação: pendente.
- Planejamento e documentos complementares: preparados em 2026-10-26 após /speckit.plan; revisão humana pendente. Ver [plano](./plan.md) e documentos associados.
- Definição de tarefas: nove tarefas preparadas em 2026-10-26 após /speckit.task; revisão humana pendente. Ver [tarefas](./tasks.md).
- Implementação: entregue após solicitação explícita /speckit.implement.
- Validação: 130/130 testes e typecheck passaram em Node 24.16.0. Node 22 não disponível nesta máquina; compatibilidade de execução nesse major ainda não verificada.
- Revisão humana final: pendente.

## 9. Decisões da implementação

A referência do usuário em /speckit.implement definiu strategy.run({ message, history }) e metrics.historyMessages. ConversationChat.runChat implementa esse contrato e respond mantém a interface HTTP. composeMessages produz histórico + usuário atual para estratégias que montem prompt. Não existem instruções de sistema atuais a acrescentar. O adaptador local usa somente message; não interpreta semanticamente o histórico.

O par é gravado por append após sucesso da estratégia em transação única, preservando RF-10 em vez de realizar duas gravações independentes. create retorna Conversation e o serviço usa seu id. Não há LLM real nem transação distribuída para efeitos de ferramentas.
