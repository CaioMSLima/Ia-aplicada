# Especificação 016 — Trace persistido e logs JSON

Data: 2026-11-02.
Status: implementação técnica solicitada por /speckit.implement com exemplo de gravação de request/trace/log. P-1/P-2 e R-1 são as premissas operacionais adotadas; Q-1/Q-2 e revisões humanas formais permanecem abertas, sem aprovação presumida. Evidências em [validação](./validation.md).

Referências: [constituição](../constitution.md), [grafo unificado](../014-grafo-unificado/spec.md), [resiliência de modelo](../015-resiliencia-modelo/spec.md), [plano para revisão](./plan.md), [tarefas para revisão](./tasks.md), [checklist](./checklists/requirements.md).

Pedido original: “Trace persistido + logs JSON; /chat: requestId no corpo e no header X-Request-id; SQLite: requests (métricas) e trace_events (node, payloads); src/obs/logger.ts: 1 linha JSON por evento, só metadados; GET /requests/:id registro + trace ordenado”.

Refinamento do comando de implementação: o exemplo de gravação inclui userId. O registro SQLite/GET passa a conter a identidade declarada após validação/projeção, nullable quando indisponível/insegura; logs continuam sem userId. RequestId permanece gerado pelo servidor, sem autenticação/idempotência implícita. Os 25 requisitos e treze aceites abaixo preservam sua numeração.

Os nomes requests/trace_events e a localização src/obs/logger.ts são restrições explícitas do pedido, não decisões adicionais. DDL, índices, assinaturas, formato definitivo do identificador e mecanismo de captura ficam no planejamento.

## 1. Contexto e problema

O [HTTP do chat](../../src/http/chat-routes.ts) retorna resposta, métricas e trace, sem identificador de requisição. Eventos são montados durante o turno e não têm armazenamento próprio. A [tradução de erros](../../src/http/errors.ts) preserva diagnóstico sanitizado de fallback em algumas falhas, mas não fornece consulta posterior do trace completo observado até a interrupção.

O [trace atual](../../src/domain/llm.ts) inclui route, action, observation, answer, summarize e fallback, com node e correlações específicas. Answer contém texto livre; portanto, persistir seu payload e emitir metadados em logs são requisitos diferentes. Métricas também distinguem uso efetivo, estimativa, consumo desconhecido e políticas auxiliares. A nova observabilidade deve conservar essas distinções.

É necessário correlacionar uma tentativa HTTP de chat, suas métricas e seus eventos, consultar o registro após o término e manter logs processáveis, sem serializar estado interno ou transformar recuperação de observabilidade em repetição de ferramentas.

### Premissas explícitas

- **P-1, condicionada a Q-1:** SQLite guarda os payloads do trace público atual, sanitizados, inclusive conteúdo permitido de answer. Logs recebem somente projeção de metadados. A alternativa é persistir apenas metadados também no banco; a pergunta foi apresentada ao usuário, sem resposta presumida.
- **P-2, condicionada a Q-2:** falha ao confirmar a persistência da observação retorna erro de armazenamento HTTP 500, quando ainda houver transporte disponível, em vez de afirmar sucesso consultável. A alternativa é entregar a resposta com diagnóstico de gravação em log. Pergunta apresentada, ainda sem resposta.
- **P-3:** requestId é gerado pelo servidor e devolvido na resposta de /chat, no corpo e em X-Request-id. Não é novo campo de entrada nem chave de idempotência; não reutilizar header fornecido pelo cliente como identificador confiável.
- **P-4:** alcance inicial é a fronteira HTTP de /chat, nos modos local/LLM, e a consulta GET pedida. CLI, outros endpoints e tarefas autônomas de aprendizado não passam a gerar registros de requests por esta feature. Resumo pertence ao trace somente quando já é atribuível ao turno, preservando suas regras de commit/compartilhamento.
- **P-5:** consulta de snapshots finalizados. Não prometer acompanhamento em tempo real, recuperação de processo morto ou consulta de uma requisição ainda em execução. Um 404 na consulta não prova que a mensagem não foi processada e não autoriza replay.

## 2. Histórias de usuário

- **US-1 (P1):** Como cliente da API, quero receber o mesmo requestId no corpo e no header, para correlacionar sucesso ou erro sem depender de logs textuais.
- **US-2 (P1):** Como operador, quero guardar métricas e trace no SQLite, para investigar um atendimento depois de sua conclusão ou falha.
- **US-3 (P1):** Como operador, quero logs de uma linha JSON contendo só metadados, para processar eventos sem divulgar conteúdo da conversa.
- **US-4 (P1):** Como mantenedor, quero consultar uma requisição e seus eventos na ordem original, para reconstruir decisões, chamadas de ferramenta e fallback.
- **US-5 (P1):** Como usuário do chat, quero que observabilidade preserve orçamento, autorização e efeitos já executados, para evitar repetições ou diagnósticos de sucesso fictícios.

## 3. Requisitos funcionais

### Identificação e correlação

- **RF-1:** Identificar cada tentativa HTTP atendida pela rota /chat por requestId opaco, único e gerado pelo servidor, antes da leitura/validação do corpo. Requisições concorrentes ou reenvios recebem IDs distintos. O ID não deve ser derivado de mensagem, usuário, credencial ou conversationId.
- **RF-2:** Devolver requestId como campo de primeiro nível no JSON de sucesso e de erro de /chat e como valor único de X-Request-id, iguais entre si. Nomes de headers seguem a semântica HTTP sem distinção de maiúsculas. Se a conexão já estiver encerrada, não forçar emissão de corpo/header; correlação interna permanece disponível.
- **RF-3:** Manter o mesmo ID para contexto, decisão, estratégias, inferências repetidas, fallback, ferramentas e finalização daquele atendimento. Não criar outro requestId por nó/retry ou confundir inferenceId/callId/revision com ID de requisição.
- **RF-4:** Preservar o schema de entrada e os campos atuais de resposta, erro, trace e métricas. Não aceitar requestId no corpo como nova entrada nem usar X-Request-id recebido para sobrescrever um registro; aplicar a regra de campos desconhecidos já existente. IDs de conversa/estratégia mantêm suas finalidades.
- **RF-5:** Correlacionar também erros de JSON, tamanho, content type, validação e método que alcançarem a rota /chat no servidor. Falhas anteriores ao atendimento da rota, como conexão rejeitada pelo parser HTTP, não recebem garantia de JSON/requestId desta feature. Correlação não implica que tais pedidos executaram um turno ou consumiram LLM.

### Registro e trace persistido

- **RF-6:** Persistir no SQLite um registro requests por requestId para cada atendimento finalizado observado, com horários de início/término, duração, resultado do atendimento, status HTTP quando efetivamente aplicável e código sanitizado de erro quando houver. Incluir modo, conversationId e rota/modelo somente quando conhecidos; não criar vínculo de conversa para uma entrada inválida.
- **RF-7:** Guardar uma projeção validada das métricas existentes: chamadas LLM/ferramentas, latência do turno, promptTokens, estimativas por fonte, pruning, seleção de contexto, resumo e roteamento/modelUsed quando disponíveis. Manter os significados atuais, incluindo null para uso desconhecido. Duração HTTP não deve sobrescrever latência do turno; dados não medidos ou inaplicáveis devem ser distinguíveis de zero.
- **RF-8:** Em falha/cancelamento, persistir apenas métricas realmente conhecidas até a finalização, sinalizando sua incompletude; não fabricar resposta bem-sucedida, métricas finais ou modelo vencedor. ModelUsed de resposta não entregue não deve ser apresentado como sucesso. Tentativas físicas e custos já observados continuam identificáveis, sem recalcular contexto ou inferir consumo a partir do número de eventos.
- **RF-9:** Relacionar trace_events ao registro requests correspondente, preservando tipo, node, sequência dentro da requisição e payload sanitizado conforme P-1/Q-1. Cada evento deve ter pai válido; identificadores/seq não podem colidir ou se misturar entre requisições. Restringir domínios fechados no SQLite conforme a constituição.
- **RF-10:** Capturar eventos já produzidos até o ponto de sucesso, falha, prazo ou cancelamento, mesmo se o nó não retornar seu delta de estado. Preservar os eventos existentes, suas regras e causalidade, inclusive action anterior a efeito, observation do resultado conhecido, fallback antes da reserva e summarize somente após seu commit. Não fabricar answer em erro nem duplicar resumo compartilhado para aparentar execução própria.
- **RF-11:** Atribuir ordem inequívoca aos eventos dentro de cada requisição e devolvê-los nessa ordem, inclusive com timestamps iguais, repetição de um nó ou múltiplos fallbacks. Timestamp ou ordenação por nome do nó não podem substituir a sequência causal. Persistir/reler o mesmo snapshot não deve multiplicar eventos.
- **RF-12:** Sob P-1, armazenar somente a projeção permitida do trace público, após validação e sanitização. Não gravar estado do grafo, mensagens/prompt completos, raciocínio interno, argumentos/resultados brutos de ferramenta, respostas brutas do provedor, headers, credenciais, cookies, stack/cause, SQL ou caminhos internos de erro. Texto livre já exibido pelo chat não é automaticamente seguro para persistência: delimitar campos/redação no planejamento; preservar posição/tipo/node e sinalizar remoção de conteúdo sem substituir fatos por valores inventados. Se Q-1 escolher metadados, excluir também conteúdo livre de answer/observation.
- **RF-13:** Confirmar registro, métricas e conjunto capturado de eventos como snapshot consistente. GET não deve observar sucesso terminal com trace parcialmente gravado nem eventos órfãos. Falha no meio da gravação não deixa agregado final incompleto ou modifica observações anteriores. Essa garantia não é uma transação global com histórico, memória ou ferramentas.
- **RF-14:** Preservar snapshots confirmados após fechar/reabrir a aplicação e inicializar as novas tabelas de forma idempotente, sem apagar tabelas ou registros existentes. Usar a configuração SQLite do projeto e interfaces de Store, mantendo consultas parametrizadas e domínio sem I/O. Definição física e evolução do schema ficam para planejamento.
- **RF-15:** Se houver desconexão/cancelamento após o servidor assumir o atendimento, finalizar a observação com resultado de cancelamento e o prefixo de eventos/métricas conhecido, quando o Store estiver operacional. Não inventar status HTTP enviado ou transformar desconexão em resposta normal. Queda abrupta do processo antes da confirmação fica fora da garantia de persistência desta fase.
- **RF-16:** Sob P-2, se a gravação do snapshot falhar e ainda for possível responder, devolver erro de domínio de armazenamento traduzido em HTTP 500, sanitizado e com o requestId original. Essa falha pode substituir o resultado HTTP que seria entregue; logs devem distinguir resultado observado do chat e falha de persistência. Não afirmar que GET encontrará um registro que não foi confirmado. Se Q-2 optar por resposta degradada, revisar este requisito/aceites antes de implementar.
- **RF-17:** Gravar observabilidade não pode repetir inferência, ferramenta, roteamento, preparação de contexto ou mensagem do usuário. Falha de gravação não desfaz histórico, resumo ou mutação já confirmados e não concede autorização para reenvio automático. Erros de negócio/modelo preservam seus contratos atuais, exceto a precedência de persistência explicitada em P-2/RF-16; budgets e cancelamento continuam vigentes.

### Consulta

- **RF-18:** Oferecer GET /requests/:id para retornar HTTP 200 com o registro identificado, suas métricas e trace sanitizado ordenado. Requisição finalizada sem eventos retorna trace vazio; os dados consultados devem corresponder ao snapshot confirmado, mesmo após reinício. Formato completo do envelope fica no contrato do planejamento, preservando requestId como vínculo inequívoco.
- **RF-19:** Validar o identificador externo com Zod segundo o formato definido para IDs; retornar 400 para ID malformado e 404 para ID bem formado sem snapshot confirmado. Método incompatível retorna 405 com Allow: GET; parâmetros de consulta não suportados retornam 400. Não responder coleção vazia ou registro de outro atendimento para mascarar erro.
- **RF-20:** GET é somente leitura: não chama modelo/ferramenta, recall/aprendizado, não cria conversa, não altera métricas/trace e não gera novo requests/trace_events por consultar um registro. Não acrescentar busca, listagem geral ou exportação em lote. Manter a fronteira local atual do servidor; requestId não é credencial de autorização.

### Logs JSON e compatibilidade

- **RF-21:** Centralizar os eventos de observabilidade pedidos em src/obs/logger.ts. Cada emissão deve ser exatamente um objeto JSON válido e uma quebra de linha, sem prefixos textuais, cores, objetos multilinha ou continuação de stack. Preservar tipos de números/booleanos/null e representar horários de forma consistente. Canal, campos exatos e níveis serão definidos no planejamento, sem impor biblioteca adicional.
- **RF-22:** Logs devem usar whitelist de metadados: identificação opaca da requisição, tipo/instante do evento, node/sequência quando aplicáveis, IDs técnicos, códigos/status e contagens/durações públicas pertinentes. Nomes de ferramenta e modelos devem ser os identificadores já validados. Não incluir payload de trace, answer, message, prompts, histórico, fatos/memórias, reason livre, argumentos/resultados de ferramenta, userId bruto, IP/headers, credencial, cause/stack ou paths internos. SQLite e logger possuem projeções distintas; logger não serializa indiscriminadamente requests/trace_events.
- **RF-23:** Emitir metadados de início, eventos de trace observados e finalização/falha de persistência com o mesmo requestId. Uma única observação lógica não deve ganhar linhas duplicadas por camadas de HTTP/serviço/SDK, regravação ou consulta GET. Requisições concorrentes podem intercalar linhas, mas sequência/correlação de cada uma permanece válida. Logs técnicos do chat não devem aparecer como texto da resposta do usuário; mensagens interativas da CLI não precisam virar eventos persistidos.
- **RF-24:** Falha do destino de logs não deve reexecutar chat/ferramentas, trocar modelo, fabricar sucesso ou impedir finalização persistida quando o Store funcionar. Evitar recursão infinita ao registrar a própria falha do logger e respeitar fechamento de recursos. Logs não substituem confirmação SQLite nem prometem entrega exatamente uma vez diante de falha de processo/dispositivo.
- **RF-25:** Cobrir a implementação com node:test/tsx em Node 22 e fakes de logger, relógio, IDs, Store e modelo, além de SQLite :memory: e reabertura em arquivo temporário. Verificar correlação, JSON de uma linha, projeções, ordem, persistência de falhas/cancelamento, isolamento e injeção de falha no agregado. Não depender de LLM/rede externa/credenciais reais ou ler .env; manter typecheck e suíte passando.

## 4. Critérios de aceite em EARS

- **CA-1 (RF-1 a RF-4):** Quando /chat concluir com sucesso local ou LLM, o sistema deve retornar o mesmo requestId no corpo e no header, usar esse ID no registro/eventos/logs e manter os campos anteriores da resposta.
- **CA-2 (RF-2, RF-4, RF-5):** Quando JSON, tamanho, content type, método ou entrada forem inválidos após alcançar /chat, o sistema deve retornar o erro correspondente com requestId igual no corpo/header, sem chamadas LLM/ferramentas fictícias ou conversa fabricada.
- **CA-3 (RF-1, RF-3, RF-9, RF-11):** Quando dois atendimentos concorrentes ou reenvios do mesmo corpo ocorrerem, o sistema deve atribuir IDs distintos e manter registros, métricas, sequências e payloads de cada um isolados; um ID enviado pelo cliente não deve sobrescrever observação anterior.
- **CA-4 (RF-6 a RF-8):** Quando o atendimento possuir métricas completas ou parciais, o sistema deve persistir somente valores observados com sua disponibilidade, preservar null de uso desconhecido e distinguir latência do turno da duração HTTP, sem atribuir resposta/modelo vencedor a uma falha.
- **CA-5 (RF-9 a RF-12):** Quando trace contiver nós repetidos ou eventos com o mesmo timestamp, o sistema deve preservar uma sequência causal inequívoca e retornar o mesmo conjunto sanitizado ordenado; regravar/reler não deve duplicar eventos.
- **CA-6 (RF-10, RF-15):** Quando um turno falhar, atingir limite/prazo ou for cancelado após produzir eventos, o sistema deve guardar o prefixo conhecido e resultado correspondente, incluindo fallback já iniciado, sem fabricar answer, perder eventos por exceção do nó ou forçar resposta em conexão encerrada.
- **CA-7 (RF-13, RF-16):** Quando ocorrer falha entre a gravação do registro e a de seus eventos, o sistema deve impedir visibilidade de um snapshot terminal parcial; sob P-2, responder 500 sanitizado com o ID original quando possível e registrar apenas metadados da falha, sem repetir o chat.
- **CA-8 (RF-14, RF-18):** Quando o processo reabrir um banco que contém snapshots confirmados, GET /requests/:id deve retornar registro, métricas e trace ordenado preservados; a inicialização não deve apagar observações ou dados anteriores.
- **CA-9 (RF-18 a RF-20):** Quando um registro sem eventos for consultado, o sistema deve retornar 200 com trace vazio; quando o ID for malformado, inexistente, método incompatível ou query não suportada, deve retornar 400/404/405 conforme contrato, sem executar modelo/ferramenta ou gerar novos registros de chat.
- **CA-10 (RF-12, RF-21, RF-22):** Quando eventos contiverem conteúdo livre, campos extras ou valores de teste que representem segredo, o sistema deve aplicar a projeção/sanitização definida para SQLite e emitir nos logs apenas metadados permitidos, sem copiar payload ou vazar o conteúdo removido. O detalhe permitido no banco depende de Q-1.
- **CA-11 (RF-21 a RF-23):** Quando um atendimento gerar início, eventos e conclusão, cada emissão do logger deve produzir uma única linha parseável como JSON, com correlação consistente e sem duplicação por callbacks ou GET, inclusive se o conteúdo original contiver quebras de linha.
- **CA-12 (RF-17, RF-24):** Quando observabilidade falhar depois de uma ferramenta mutante ou append confirmado, o sistema deve preservar o efeito real sem replay/rollback fictício; se somente o logger falhar, deve permitir conclusão persistida e não entrar em recursão de logs.
- **CA-13 (RF-25):** Quando a implementação for concluída, os cenários e regressões HTTP/local/LLM, resiliência, ferramentas, histórico e resumo devem passar com fakes e SQLite em Node 22, junto do typecheck, sem rede externa ou chave real.

## 5. Fora de escopo

- Dashboard, listagem/paginação de requisições, filtros, exportação, OpenTelemetry, tracing distribuído, monitoramento externo ou novo provedor de logs.
- Streaming de eventos, consulta em tempo real de turno em execução, retomada de processo morto ou garantia de registro após encerramento abrupto antes do commit.
- Reutilizar requestId do cliente, idempotência do pedido, replay automático, retry de ferramenta, alteração de budgets ou rollback distribuído.
- Persistir corpos HTTP, prompts, estado integral do grafo, raciocínio interno, credenciais ou payloads brutos de provedor/ferramentas.
- Auditar todos os endpoints/CLI ou criar requests para jobs autônomos de aprendizado. Eventos de resumo só seguem as regras atuais quando pertencem ao trace do atendimento.
- Autenticação/tenancy nova, publicação remota do servidor, retenção/expurgo automático, rotação/exportação de logs, criptografia nova ou migração destrutiva do banco.
- Código de aplicação, DDL, escolha de índices, esquema de redaction, biblioteca de logging, novos pacotes ou assinaturas de integração nesta fase.

## 6. Questões em aberto e passagem de fase

- **Q-1 — payload SQLite:** pergunta apresentada ao usuário: guardar trace atual sanitizado (incluindo texto permitido da resposta) ou apenas metadados também no banco? Sem resposta, P-1 mantém a primeira opção como proposta, sem autorização presumida para ampliar dados guardados. Delimitação de campos livres e sanitização deve ser revisada antes da implementação.
- **Q-2 — falha de persistência:** pergunta apresentada: retornar erro de armazenamento ou entregar resposta sem garantia de consulta posterior? Sem resposta, P-2 propõe erro 500 e explicita a precedência em RF-16; ainda não é escolha confirmada.
- **P-3 a P-5 para revisão:** geração do ID no servidor/resposta; alcance HTTP nos dois modos; consulta de snapshots finalizados. A redação não exige aceitar ID externo nem acompanhamento em tempo real.
- **Planejamento:** fechar formato/validação de ID, envelope e erros públicos; campos/versão do registro e projeções de payload/log; representação de métricas parciais e cancelamento; captura do prefixo causal em falha; correlação de summarize sem duplicação; consistência entre agregado, histórico e efeitos já confirmados; fronteira de confirmação, schema SQLite não destrutivo e recursos; backpressure/falha do destino de logs; limites de tamanho sem truncamento silencioso.
- **Limites de exposição:** o GET usa a fronteira local já existente, sem criar autorização por requestId. Conteúdo livre no banco, se confirmado em Q-1, não torna logs ou consultas autorização para expor mensagens/segredos adicionais. Retenção futura precisa de escopo próprio.

Histórico: na especificação, plano e tarefas foram criados como marcadores. Em 2026-11-02, /speckit.plain foi interpretado como planejamento da feature 016 e o plano/quatro complementos foram preparados para revisão. Depois, /speckit.task produziu 29 tarefas com dependências e critérios verificáveis, inicialmente todas abertas. O pedido posterior /speckit.implement com exemplo autorizou a execução técnica; a gravação foi integrada pela fronteira HTTP/serviço para cobrir também erro/cancelamento. Q-1/Q-2 e revisão de R-1 permanecem pendentes, sem marcar aprovação humana. O progresso real fica nas [tarefas](./tasks.md) e [evidências](./validation.md).

**R-1 — refinamento técnico proposto pelo planejamento, pendente de revisão:** sob P-2, confirmar o banco antes de responder não comprova entrega de rede. O plano propõe selar o snapshot antes do envio, identificar o status como preparado (não entregue), registrar cancelamento observado até essa selagem e não reabrir o agregado por desconexão posterior. Essa fronteira detalha a leitura de RF-6/RF-15/P-5; se for necessário acompanhar entrega/cancelamento depois do commit, revisar explicitamente contrato/escopo antes de implementar. Não tratar o refinamento como confirmação humana.

### Fontes consultadas

Context7 resolveu Node.js para `/websites/nodejs_latest-v22_x_api`, documentação oficial da linha 22. Foram consultadas [SQLite](https://nodejs.org/docs/latest-v22.x/api/sqlite.html) e [HTTP](https://nodejs.org/docs/latest-v22.x/api/http.html): a pesquisa confirma a base nativa já adotada e a distinção entre concluir/encerrar a resposta e manter uma conexão disponível. Não foram escolhidos DDL, transações específicas, callbacks ou mecanismos de logging nesta fase. As fontes não substituem as decisões humanas sobre Q-1/Q-2 nem são evidência de implementação.
