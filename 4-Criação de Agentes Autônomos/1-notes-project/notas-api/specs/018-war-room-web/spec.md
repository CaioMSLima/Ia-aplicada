# Feature 018 — War Room web do OpsPilot

Status: especificação para revisão; esclarecimento Q-1 pendente de resposta individual. Planejamento solicitado posteriormente em /speckit.planing, sob proposta P-6, sem revisão formal presumida. Data: 2026-11-05.
Referências: [constituição](../constitution.md), [design](../../.github/instructions/designn.instrucions.md), [instrução automática](../../.github/instructions/design.instructions.md), [checklist](./checklists/requirements.md), [plano para revisão](./plan.md), [tarefas pendentes](./tasks.md).

## 1. Contexto e problema

O operador precisa conversar com o OpsPilot pelo navegador, inspecionar o trace de uma resposta e decidir sobre ações pendentes em uma War Room. O pedido define frontend em `web/` com Vite, React e TypeScript, chat integrado a `POST /chat`, controle “Ver raciocínio”, cartões para HTTP 202 com Aprovar/Negar, engrenagem para URL da API, base pública `/opspilot/` e suporte a CORS.

Inspeção realizada: [chat HTTP](../../src/http/chat-routes.ts) devolve 200 no sucesso, requestId no corpo e cabeçalho X-Request-id. A [entrada](../../src/domain/conversation.ts) exige message e userId, com conversationId e strategy opcionais. O [contrato de resposta](../../src/service/chat-contracts.ts) contém answer, action, data, mode, conversationId e métricas; trace é opcional. Existem [eventos tipados](../../src/domain/llm.ts) route, action, observation, answer, summarize e fallback. A [consulta por request](../../src/http/request-routes.ts) expõe o snapshot persistido, com [trace sanitizado e política de ocultação](../../src/domain/request-observation.ts).

O [servidor atual](../../src/http/server.ts) não oferece rota de decisão de aprovação nem política CORS explícita. Retorno 202 e aprovação são requisitos novos, não contratos existentes. Os registros atuais também restringem sucesso a HTTP 200; evolução para 202 precisa de compatibilidade explícita.

Este documento especifica comportamento. Não instala dependências, altera o backend, implementa componentes ou publica a aplicação.

## 2. Histórias de usuário

- Como operador, quero enviar mensagens e continuar a mesma conversa, para investigar uma ocorrência sem perder o contexto.
- Como operador, quero abrir “Ver raciocínio” em cada resposta, para consultar os eventos de execução e seus resultados.
- Como operador, quero revisar uma ação pendente e escolher Aprovar ou Negar, para controlar alterações antes de sua execução.
- Como operador, quero configurar a URL da API pela engrenagem, para usar a War Room com a instância correta.
- Como pessoa que usa teclado, leitor de tela ou tema escuro, quero executar o mesmo fluxo com feedback acessível, para operar com autonomia.

## 3. Premissas para revisão

- P-1: “chat → /chat” significa integrar o chat à rota HTTP existente; a página inicial da War Room é `/opspilot/`. Não se exige uma rota de página `/opspilot/chat`.
- P-2: “202 vira cartão aprovado/negar” significa cartão **pendente**, com botões **Aprovar** e **Negar**. O estado **Aprovado** só aparece após confirmação do servidor; 202 por si só não comprova aprovação ou execução.
- P-3: “Ver raciocínio” é o rótulo solicitado para visualizar eventos observáveis e tipados do trace. A interface não inventa pensamento interno nem reconstrói texto ocultado pela API.
- P-4: a primeira versão atende uma conversa ativa por vez, com userId local estável explicitamente identificado como identificador operacional, sem equivalência a autenticação. O mecanismo será definido no planejamento. Histórico navegável após recarregar não é requisito desta versão.
- P-5: a configuração inicial usa a origem da página como URL da API; o operador pode substituí-la por URL HTTP(S) absoluta, inclusive com prefixo de caminho, persistida no navegador. Ao trocar API, iniciar um contexto separado, sem reenviar mensagens ou decisões da instância anterior.
- P-6: propor contrato de aprovação de ponta a ponta no backend, sujeito à resposta de Q-1. Se o escopo for apenas frontend, a entrega integrada depende de uma API futura, sem simular sucesso.

## 4. Requisitos funcionais

- **RF-1 — Aplicação:** disponibilizar a War Room em `web/`, com Vite, React e TypeScript strict, preservando o backend Node HTTP e os contratos existentes. Exibir título, conversa, composição de mensagem, acesso ao trace e configurações em hierarquia clara.
- **RF-2 — Chat:** enviar mensagem válida por POST /chat em JSON com message e userId e, após a primeira resposta, reutilizar conversationId retornado. Validar limites do contrato atual: mensagem não vazia de até 2.000 caracteres após trim, sem NUL; userId válido. Mostrar erro junto ao campo e impedir envio inválido.
- **RF-3 — Estados do turno:** distinguir mensagem enviada, aguardando resposta, resposta recebida, erro e resultado desconhecido por interrupção. Impedir envio duplicado enquanto o turno estiver em andamento; preservar texto para recuperação e conversa anterior. Não repetir automaticamente POST depois de timeout ou desconexão, pois uma operação pode já ter sido executada.
- **RF-4 — Resposta:** apresentar answer como resposta do assistente, mantendo vínculos com conversationId e requestId. Conteúdo retornado pela API deve ser exibido sem executar HTML ou scripts. Falha HTTP ou resposta incompatível não pode aparecer como sucesso.
- **RF-5 — Trace tipado:** oferecer “Ver raciocínio” associado ao turno e abrir uma região de detalhes acessível. Exibir eventos por tipo, na ordem recebida, com nomes compreensíveis e campos permitidos: roteamento, ação, observação, resposta, sumarização e fallback. Correlacionar action/observation por callId quando disponível. Distinguir dados do trace da resposta de dados persistidos; respeitar ordem seq e timestamps quando presentes.
- **RF-6 — Limites do trace:** mostrar estados sem trace, carregando, falha e conteúdo ocultado. Permitir consultar GET /requests/{requestId} para obter o snapshot sanitizado quando necessário, inclusive em falhas com requestId. Não preencher valores null, redigidos ou ausentes com inferências; não exigir rede ao abrir trace já disponível. Tipo desconhecido deve produzir indicação de evento não suportado sem derrubar o chat.
- **RF-7 — HTTP 202:** quando POST /chat retornar 202 com proposta válida de aprovação, mostrar cartão pendente contendo identificação, resumo da ação, alvo e consequências conhecidas, com Aprovar e Negar. Associar cartão à conversa, ao request e à proposta. Um 202 genérico sem proposta válida deve indicar processamento/contrato incompatível e não habilitar decisão.
- **RF-8 — Decisão humana:** enviar somente a decisão escolhida explicitamente, vinculada à proposta e à instância da API que a emitiu. Durante envio, desabilitar ambas as ações. Refletir estado confirmado pelo servidor e separar “decisão aprovada” de “ação executada”. Negação confirmada não executa a ação. A interface não transforma uma resposta textual do modelo em autorização.
- **RF-9 — Consistência da aprovação:** propostas expiradas, já decididas ou incompatíveis devem ter feedback específico, sem nova execução. Cliques repetidos, concorrência entre clientes e repetição após falha não podem provocar execução duplicada. Se a resposta da decisão se perder, informar resultado desconhecido e reconciliar com o servidor antes de permitir nova tentativa. Detalhes de consulta, identidade, validade e deduplicação pertencem ao contrato do planejamento.
- **RF-10 — Backend de aprovação, condicionado a Q-1:** fechar contrato validável para emissão 202, identificação e consulta de proposta, decisão, resultado e erros. Garantir que ações que exigem aprovação aguardem decisão no servidor, preservando guardrails e compatibilidade. Incluir persistência local pela Store se necessária à garantia de decisão única e recuperação. Não fabricar endpoints ou envelopes como se já existissem.
- **RF-11 — Configurações:** a engrenagem deve ser um botão com nome acessível e abrir painel/diálogo com URL atual da API, campo rotulado, Salvar e Cancelar. Validar URL absoluta HTTP(S), sem credenciais embutidas, query ou fragmento; manter prefixos de caminho e normalizar barra final. URL inválida não substitui a configuração anterior. Cancelar não altera a configuração. Salvar persiste preferência, mostra destino ativo e não transmite conteúdo anterior.
- **RF-12 — Separação de instâncias:** toda chamada nova de chat, trace e aprovação usa a API ativa com seu prefixo preservado. Trocar de destino isola conversationId, requestId, propostas e respostas tardias da instância anterior. Não mover cartões pendentes para outra API. Configuração não inclui chaves de modelo ou segredos.
- **RF-13 — Base pública:** carregar página, assets e navegação sob /opspilot/ em desenvolvimento e no build servido. Recarregar a página e abrir detalhes/configurações não pode causar 404 de assets nem remover o prefixo público. A base da interface não deve ser inserida automaticamente nas rotas da API: com API https://api.exemplo.test, chat vai a https://api.exemplo.test/chat.
- **RF-14 — CORS na API:** permitir chamadas do navegador somente para origens configuradas explicitamente, incluindo origem de desenvolvimento e origem de publicação aprovadas no ambiente. Atender preflight OPTIONS para os métodos e cabeçalhos necessários, incluindo POST JSON e GET. Enviar os cabeçalhos CORS também em respostas 200, 202 e erros das rotas permitidas, expor X-Request-id e variar por Origin quando a resposta depender dele. Origem não permitida não recebe autorização CORS. Preflight não chama chat, modelo, ferramenta ou decisão.
- **RF-15 — Falhas de conexão:** mostrar orientação acionável para API inacessível, bloqueio de rede/CORS e conteúdo misto HTTPS/HTTP. Não afirmar que o navegador identificou a causa CORS quando a falha é indistinguível de erro de rede. Não tentar contornar políticas do navegador; acesso de mesma origem continua funcionando. CORS não substitui autorização ou os guardrails da API.
- **RF-16 — Design:** aplicar integralmente as diretrizes referenciadas: hierarquia tipográfica, ação principal clara por contexto, escala existente ou 4/8/12/16/24/32/48/64 px, alinhamentos e layout responsivo. Diferenciar conversa vazia, trace ausente, carregamento, erro e proposta pendente, cada qual com texto e ação útil quando cabível.
- **RF-17 — Tema e acessibilidade:** oferecer temas claro/escuro completos, padrão pelo sistema, tokens semânticos e contraste AA. Garantir teclado, foco visível, rótulos, anúncio de atualizações sem roubar foco, redução de movimento, zoom 200% e reflow a 320 CSS px. Detalhes e configurações devem abrir/fechar com foco previsível e devolvê-lo ao acionador; diálogos modais devem conter foco e permitir Escape.
- **RF-18 — Verificação e regressão:** definir testes offline de chat, validação, estado 202, decisões, resultado desconhecido, troca de API, trace tipado e sanitizado, base pública, CORS/preflight e regressão dos contratos existentes. Validar build e typecheck do frontend, typecheck e testes do backend e inspeção manual de teclado, temas e responsividade. Testes não podem depender de provedor real, credenciais nem leitura de arquivos de ambiente.

## 5. Critérios de aceite em EARS

- **CA-1 (RF-1, RF-13):** Quando a War Room for aberta ou recarregada em /opspilot/ no servidor de desenvolvimento e no build servido, o sistema deve carregar página e assets sem 404 e manter configurações/detalhes utilizáveis.
- **CA-2 (RF-2, RF-4):** Quando duas mensagens válidas forem enviadas sucessivamente, o sistema deve enviar a primeira a POST /chat com userId válido e reutilizar na segunda o conversationId recebido, exibindo respostas ligadas aos respectivos requests.
- **CA-3 (RF-2, RF-3):** Quando a mensagem estiver vazia, exceder 2.000 caracteres ou contiver NUL, o sistema deve indicar validação sem envio; quando houver turno em andamento, deve impedir POST duplicado.
- **CA-4 (RF-3, RF-4, RF-15):** Quando ocorrer HTTP 4xx/5xx, JSON incompatível ou interrupção de rede, o sistema deve manter o histórico, exibir erro/resultado desconhecido apropriado e não reenviar automaticamente a operação.
- **CA-5 (RF-5, RF-6):** Quando “Ver raciocínio” for acionado para trace com os seis tipos conhecidos, o sistema deve exibir os eventos ordenados com seus campos tipados; quando houver conteúdo ocultado, trace vazio, erro de consulta ou tipo desconhecido, deve explicar o estado sem fabricar informação ou bloquear o chat.
- **CA-6 (RF-6):** Quando a consulta de snapshot for necessária, o sistema deve buscar somente o requestId do turno na instância correspondente e preservar redacted, redactionReason e valores null; quando o trace já estiver disponível, deve abri-lo sem refazer o chat.
- **CA-7 (RF-7):** Quando chegar 202 com proposta válida, o sistema deve mostrar cartão pendente com Aprovar/Negar e resumo da ação, sem marcar aprovação ou execução; quando faltar identificação válida de proposta, deve impedir decisões.
- **CA-8 (RF-8 a RF-10):** Quando o operador aprovar ou negar, o sistema deve enviar somente a decisão escolhida, bloquear cliques concorrentes e refletir o resultado confirmado; quando a decisão for negar, a ação não deve ser executada.
- **CA-9 (RF-9, RF-10):** Quando houver decisão duplicada, proposta expirada, concorrência entre clientes ou perda da resposta, o sistema deve impedir execução duplicada e permitir reconciliação do estado confirmado sem assumir sucesso.
- **CA-10 (RF-11, RF-12):** Quando uma URL válida for salva, o sistema deve persistir o destino e usá-lo nas novas chamadas, preservando prefixos; quando a URL for inválida ou Cancelar for acionado, deve manter o destino anterior.
- **CA-11 (RF-12, RF-13):** Quando a API for trocada com turno ou proposta pendente, o sistema deve isolar o contexto antigo e ignorar respostas tardias na nova conversa; quando a API não tiver prefixo /opspilot/, não deve acrescentá-lo.
- **CA-12 (RF-14, RF-15):** Quando o navegador fizer preflight de uma origem permitida, o sistema deve permitir métodos/cabeçalhos necessários sem efeitos de negócio, incluindo CORS nas respostas de sucesso e erro; quando a origem não for permitida, não deve receber autorização CORS.
- **CA-13 (RF-16, RF-17):** Quando a interface for usada em tema claro/escuro, somente por teclado, com zoom de 200% ou largura de 320 CSS px, o sistema deve manter conteúdo e ações acessíveis, foco visível e feedback dos estados sem depender só de cor.
- **CA-14 (RF-18):** Quando a feature for validada para entrega, o sistema deve ter evidências de testes offline, build, typechecks e inspeção manual, sem alegar aprovação humana automática.

## 6. Fora de escopo

- Dashboard de métricas /status, gráficos, gerenciamento completo de incidentes ou catálogo de runbooks fora das respostas do chat.
- Streaming, WebSocket, colaboração em tempo real, anexos, áudio e múltiplas conversas navegáveis.
- Expor conteúdo ocultado, prompts internos, credenciais ou raciocínio privado do modelo.
- Novo sistema de login, multi-tenant ou gestão de chaves de modelo pelo navegador.
- Alteração das estratégias do agente, budgets, preços, sumarização ou regras de negócio não necessárias à aprovação.
- Deploy, infraestrutura de hosting, migração destrutiva de dados e implementação nesta fase.
- Escolha antecipada de bibliotecas de UI/roteamento/estado, schemas novos ou formato exato de endpoints de aprovação; pertencem ao planejamento.

## 7. Questões em aberto e passagem de fase

- **Q-1 — Esclarecimento solicitado ao usuário:** incluir nesta feature o contrato e o fluxo de aprovação no backend, ou entregar somente frontend dependente de uma API futura? RF-10 e os aceites de ponta a ponta permanecem condicionados à resposta. Não considerar a especificação fechada antes do esclarecimento.
- **Q-2 — Planejamento:** fechar envelope 202 e tipos da proposta/decisão, consulta para reconciliação, expiração, deduplicação, autorização e compatibilidade dos snapshots que hoje aceitam sucesso somente com 200.
- **Q-3 — Planejamento:** definir origens efetivas de desenvolvimento/publicação e como serão configuradas no servidor; não inventar domínios ou habilitar todas as origens.
- **Q-4 — Revisão de premissas:** confirmar P-1 a P-6, especialmente página sob /opspilot/, identificação local e URL inicial de mesma origem.
- **Q-5 — Planejamento:** definir recuperação do trace entre resposta e snapshot, sem confundir formatos; estratégia de userId, contexto por instância e configuração sem segredos.

O pedido posterior /speckit.planing autorizou elaborar o [plano para revisão](./plan.md) e seus complementos: [pesquisa](./research.md), [modelo de dados](./data-model.md), [contratos](./contracts/README.md) e [quickstart](./quickstart.md). O planejamento adota P-6 como proposta de backend integrado, mantendo Q-1 sem resposta individual e sem presumir revisão formal da especificação. As [tarefas](./tasks.md) continuam como marcador, sem decomposição ou implementação.

Histórico: 2026-11-05 — pedido /speckit.specify registrado; memória, comando local de especificação, constituição, design e contratos atuais inspecionados. Próximo número livre 018 confirmado. Documentação oficial do Vite consultada via Context7 para a separação entre base pública e API; [base pública](https://github.com/vitejs/vite/blob/main/docs/config/shared-options.md) e [servidor de desenvolvimento](https://github.com/vitejs/vite/blob/main/docs/config/server-options.md). Q-1 apresentada ao usuário; sem resposta registrada até a elaboração deste rascunho.

Atualização de fase — 2026-11-05: /speckit.planing registrado como autorização para elaborar o plano técnico da 018. Q-1 não foi respondida individualmente; a proposta de backend completo foi planejada com decisão explícita D-1 para revisão. Os 18 RF e 14 CA foram preservados; nenhuma revisão humana foi marcada.


Atualização de implementação — 2026-11-05: /speckit.implement autorizou a execução técnica do plano, adotando o backend integrado proposto em P-6/D-1. O pedido não foi registrado como resposta individual retroativa de Q-1 nem como revisão formal automática. A entrega e as validações reais estão nas [evidências](./validation.md); pendências formais continuam no [checklist](./checklists/requirements.md).

Alteração solicitada — 2026-11-06: o usuário pediu substituir as gravidades públicas por low/medium/high (mediu normalizado no chat). Essa mudança autoriza atualizar contratos, agente, exemplos, UI e testes existentes; o armazenamento SQLite v1 será preservado por codec, sem reconstrução de tabelas ou perda de histórico. As equivalências de classificação são high↔sev1, medium↔sev2 e low↔sev3 exclusivamente na persistência. Nomes antigos/critical não são novos valores públicos aceitos.

Correção de aceite — 2026-11-06: a captura do usuário mostrou a rejeição indevida de “Quero que crie um incidente medio no checkout sobre pagamento”. A mensagem atual com ação, serviço e gravidade deve autorizar a proposta sem exigir repetição de uma sintaxe rígida. No chat, mediu/médio/média equivalem a medium, baixo/baixa a low e alto/alta a high; o contrato das ferramentas continua canônico. O assunto pode compor o título. A War Room mantém 202 e Aprovar/Negar antes do efeito; negação, condição, citação, contexto histórico e ambiguidade não concedem autorização. A compatibilidade do interpretador local legado é preservada.
