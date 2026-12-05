# Especificação 009 — Memória semântica por usuário

Data: 2026-10-27.
Status: implementação e validação técnica concluídas; revisão humana pendente.

Referências: [constituição](../constitution.md), [conversa persistente](../007-conversa-persistente/spec.md), [agente LLM](../008-agente-llm-com-ferramentas/spec.md), [plano](./plan.md), [tarefas](./tasks.md), [checklist](./checklists/requirements.md).

## 1. Contexto e objetivo

O chat atual persiste conversas e fornece até 12 mensagens recentes à estratégia. Não há memória semântica por usuário: fatos de conversas antigas ou fora da janela não são recuperados.

Adicionar MemoryStore com remember, recall e forget isolados por userId. Embeddings são calculados localmente com all-MiniLM-L6-v2 e persistidos em SQLite. O chat consulta fatos relevantes e os fornece como contexto ao modelo, sem depender de coincidência lexical.

A pasta 009-memoria-semantica e seu diretório checklists já estavam vazios antes deste pedido; foram reutilizados sem sobrescrever documentos existentes.

### Normalização do pedido

- rember → remember.
- @huggingface/tranformers → @huggingface/transformers.
- pooling mena → pooling mean.
- embeddings.ta → [src/memory/embeddings.ts](../../src/memory/embeddings.ts) (arquivo futuro).
- uder_id → user_id.
- Manter o caminho solicitado [src/memory-store.ts](../../src/memory-store.ts) (arquivo futuro), em vez de movê-lo silenciosamente para src/store.

O pacote, modelo, pooling, normalização, BLOB e limiares são requisitos explícitos; não escolhas livres do planejamento.

## 2. Histórias de usuário

- **US-1 (P1) — Registrar fato:** Como usuário da interface de memória, registro um fato para recuperá-lo depois, evitando duplicatas de significado muito próximo.
- **US-2 (P1) — Recuperar por significado:** Como usuário, faço pergunta com palavras diferentes e recebo fatos semanticamente relevantes do meu próprio conjunto de memórias.
- **US-3 (P1) — Usar memória no chat:** Como usuário, envio userId e a conversa recebe fatos relevantes, inclusive em uma conversa nova com o mesmo userId.
- **US-4 (P1) — Esquecer:** Como usuário, removo uma memória minha por ID para que ela deixe de participar de novos recalls.
- **US-5 (P2) — Inferência local reproduzível:** Como desenvolvedor, uso inferência local e testes com vetores controlados, separando algoritmo de busca da qualidade real do modelo.

## 3. Requisitos funcionais

### Embeddings locais

- **RF-1:** Usar @huggingface/transformers com pipeline feature-extraction e modelo all-MiniLM-L6-v2 compatível com Transformers.js. Referência de pesos ONNX: Xenova/all-MiniLM-L6-v2. Fixar versão/revisão e configuração efetiva no planejamento; não substituir por modelo multilíngue sem revisão.
- **RF-2:** Toda extração deve usar pooling mean e normalize true. Produzir vetor Float32 com 384 componentes finitos e norma L2 próxima de 1; rejeitar dimensão inválida, valores não finitos ou vetor de norma zero, sem persistir dados incompletos.
- **RF-3:** Centralizar extração em src/memory/embeddings.ts com singleton lazy da inicialização: importar o módulo ou iniciar a aplicação não deve baixar/carregar o modelo. Chamadas simultâneas devem compartilhar a mesma promessa de carregamento. Se ela falhar, uma tentativa posterior deve poder inicializar novamente.
- **RF-4:** A inferência ocorre no processo local, sem enviar fatos/consultas a uma API de embeddings e sem chave de provedor. O primeiro uso pode baixar pesos públicos para cache; documentar que isso exige rede até os artefatos estarem disponíveis. Com cache preparado, inferência e testes reais devem poder executar sem rede.
- **RF-5:** Expor contrato Embedder injetável para testes e composição; fake não carrega dependência pesada, não baixa pesos e não consulta rede. Usar a mesma versão/configuração de embedding no remember e recall; não misturar silenciosamente espaços vetoriais incompatíveis.

### MemoryStore e SQLite

- **RF-6:** Disponibilizar MemoryStore com métodos assíncronos remember(userId, fact), recall(userId, query) e forget(userId, id), acessíveis pela camada de serviço e injetáveis na composição. O armazenamento solicitado reside em src/memory-store.ts; matemática pura deve permanecer separada de I/O.
- **RF-7:** Criar tabela memories no SQLite operacional, com colunas id, user_id, fact, embedding e created_at, usando esquema idempotente, parâmetros vinculados e índice por user_id. id é UUID gerado pelo servidor; user_id/fact são textos não vazios; embedding é BLOB; created_at registra instante UTC de criação. Tipo físico do instante será definido no planejamento.
- **RF-8:** Serializar vetor em Float32 binário com tamanho esperado de 1536 bytes (384 × 4). Reconstruir sem erro de alinhamento de Buffer e sem truncar dimensões. Definir ordem de bytes e validações no planejamento; memória corrompida deve gerar erro de armazenamento, não um score inventado.
- **RF-9:** Validar userId, fact, query e id antes de I/O ou extração. Trim deve rejeitar texto vazio sem alterar o significado do fato. Não usar userId global implícito. Limites máximos e política de truncamento/tokenização devem ser definidos no planejamento, explicitando limites do modelo.
- **RF-10:** remember compara o embedding do fato com todas as memórias do mesmo usuário. Se algum produto escalar for estritamente maior que 0.92, não inserir nem atualizar fato/data/embedding existentes e devolver stored false com o ID da memória correspondente. Se houver múltiplas candidatas, escolher maior score e desempatar deterministicamente.
- **RF-11:** Na ausência de duplicata acima de 0.92, remember insere um fato e devolve novo id com stored true. Score exatamente 0.92 não é deduplicação. A condição de deduplicação deve permanecer válida sob duas operações concorrentes na mesma instância/banco, sem transação aberta durante extração assíncrona.
- **RF-12:** recall calcula o produto escalar da consulta com cada memória do mesmo userId, filtra scores maiores ou iguais a 0.3, ordena em ordem decrescente e retorna no máximo três itens { id, fact, score }. Filtrar antes do corte top-3; desempatar por created_at e id em ordem ascendente.
- **RF-13:** Usuário sem memórias ou sem fatos acima do limiar recebe []. No caso de zero memórias, não é necessário inicializar o modelo. Consulta não deve gravar fatos ou atualizar created_at.
- **RF-14:** forget remove somente a linha cujo id e user_id correspondam ao pedido. Retornar true quando remover; false para ID inexistente ou pertencente a outro usuário, sem remover nada deste. Nova chamada recall não pode recuperar o fato apagado. Repetir forget retorna false.
- **RF-15:** Persistência deve sobreviver ao fechamento/reabertura de arquivo e coexistir com tabelas de conversas/operações sem apagar ou semear memórias automaticamente. Respeitar OPSPILOT_DB e propriedade/fechamento dos recursos na composição. Testes principais usam :memory: por caso.

### Integração com o chat

- **RF-16:** Acrescentar userId obrigatório, string não vazia, ao corpo de POST /chat, preservando message e conversationId opcional. Ausência/null/vazio/tipo inválido resulta em 400 antes de extrair, gerar resposta ou executar ferramentas. Atualizar exemplos e testes do contrato anterior: esta é uma mudança explícita de entrada, sem default compartilhado entre usuários.
- **RF-17:** Consultar recall(userId, mensagem original) antes da geração e compor os fatos retornados em bloco de contexto separado da mensagem original e do histórico de 12 mensagens. Preservar papéis, ordem e a mensagem atual uma vez. Não ampliar artificialmente historyMessages com fatos recuperados.
- **RF-18:** O agente LLM deve tratar os fatos como dados/preferências do usuário, sem transformá-los em instruções de sistema ou autorização de ferramentas. A política de mutação da feature 008 recebe somente message original; nunca o bloco de memórias enriquecido. Memória com texto de abertura/resolução não autoriza ação.
- **RF-19:** Acrescentar metrics.recalledMemories com a contagem de fatos efetivamente fornecidos ao contexto (0 a 3), mantendo métricas atuais e historyMessages. Não incluir embedding binário no prompt, trace ou JSON de resposta.
- **RF-20:** Preservar o comportamento determinístico do modo local: executar apenas message original, sem concatenar os fatos ao comando. recall pode ser fornecido como campo separado à estratégia e medido no serviço; a compreensão semântica dos fatos pertence ao modo llm, sem alegar que local passou a interpretar memórias.
- **RF-21:** Um turno não chama remember automaticamente nem grava a mensagem inteira como fato. Aprendizado/reflexão pós-turno permanece fora de escopo. Persistir user/assistant com texto original conforme feature 007, sem duplicar o bloco de memórias em messages.
- **RF-22:** Falhas de embedding/armazenamento devem virar erros de domínio sanitizados nas bordas, sem apresentar ausência de memória como se fosse sucesso. Não chamar o modelo nem executar ferramentas se recall falhar. Preservar cancelamento: depois de abort não gerar resposta, gravar turno ou executar novas ferramentas; cancelamento não precisa interromper computação nativa já iniciada, mas seu resultado tardio deve ser descartado.

### Testes e documentação

- **RF-23:** Testar dedup, recall, forget, thresholds, isolamento e BLOB com Embedder fake, vetores normalizados controlados e SQLite :memory:. Não substituir a busca por substring, palavras-chave ou score fixo no código de produção.
- **RF-24:** Incluir teste de integração do modelo real em que recall retorna fato relevante para consulta sem palavras em comum. Conferir ausência de interseção de tokens normalizados entre fato e consulta e presença do fato no top-3 com score >= 0.3. Um fake sozinho não comprova semântica.
- **RF-25:** Separar teste real com pesos pré-carregados da suíte rápida sem rede; documentar preparo de cache, comando explícito e evidência de execução. Se o teste real não puder rodar, registrar como pendente, sem afirmar que o aceite semântico passou.
- **RF-26:** Manter testes e typecheck verdes em Node 22 e documentar dependência/cache, userId obrigatório, parâmetros numéricos, métodos de gestão e limites linguísticos. Não ler .env, usar chave real ou modificar dados pessoais nos testes.

## 4. Critérios de aceite

- **CA-1 (RF-1 a RF-5):** Quando o módulo for importado e a aplicação iniciar sem uso de memória, nenhum carregamento/download deve ocorrer; quando duas extrações iniciais concorrerem, deve haver uma única inicialização com pooling mean/normalize true; falha inicial permite tentativa posterior.
- **CA-2 (RF-2, RF-7, RF-8):** Quando um fato for gravado, seu vetor normalizado deve virar BLOB de 1536 bytes e ser reconstruído com os mesmos 384 componentes dentro da tolerância Float32; dimensão/NaN/norma zero/BLOB inválidos devem ser recusados com erro.
- **CA-3 (RF-10, RF-11):** Quando existir fato com score 0.9201 para o candidato, remember deve devolver stored false e ID existente sem alterar a linha; quando score for exatamente 0.92, deve permitir stored true. Os testes devem controlar a comparação sem depender de arredondamento acidental.
- **CA-4 (RF-10, RF-11):** Quando dois remembers equivalentes forem concorrentes, não devem criar duas memórias acima do limiar no mesmo usuário; em usuários diferentes, deduplicação não deve cruzar conjuntos.
- **CA-5 (RF-12, RF-13):** Quando houver mais de três candidatos, recall deve filtrar >= 0.3 antes de selecionar os três maiores, com desempate estável; incluir caso exatamente 0.3, abaixo do limiar e conjunto vazio, sem alteração dos dados.
- **CA-6 (RF-14):** Quando forget usar id próprio, deve remover uma vez; repetir retorna false. Quando usar id alheio, deve retornar false e preservar a memória do outro usuário.
- **CA-7 (RF-15):** Quando arquivo temporário for reaberto, os fatos e vetores devem continuar recuperáveis; inicializar novamente o esquema não deve modificar dados anteriores de memória, operações ou conversas.
- **CA-8 (RF-16, RF-22):** Quando POST /chat não trouxer userId válido, deve retornar 400 sem chamar embedder/modelo/ferramentas; quando recall falhar ou o turno abortar, não deve confirmar um par de mensagens nem iniciar mutações tardias.
- **CA-9 (RF-17 a RF-21):** Quando recall fornecer três fatos, o fake de modelo deve receber os fatos em contexto separado, histórico correto e mensagem atual única; historyMessages deve manter sua contagem e recalledMemories deve ser 3. A mensagem persistida do usuário deve continuar original.
- **CA-10 (RF-18, RF-20):** Quando uma memória contiver ordem para abrir incidente e o usuário apenas perguntar pelo nome, nenhuma mutação deve ser autorizada; no modo local, o interpretador deve receber só o comando atual.
- **CA-11 (RF-12, RF-24, RF-25):** Quando o teste com embeddings reais comparar um fato e uma paráfrase sem tokens em comum, recall deve encontrar o fato com score >= 0.3 sem busca lexical ou fake. Fixar fixture após verificar o modelo escolhido e registrar o score observado, não presumido.
- **CA-12 (RF-19, RF-23, RF-26):** Quando suíte rápida e typecheck forem executados, devem passar sem rede e credenciais, cobrindo memória e regressão dos contratos atualizados; guia deve distinguir essa evidência do teste real de semântica.

## 5. Dados e invariantes

Memory: id, user_id, fact, embedding BLOB e created_at. Não acrescentar vetor textual ou dados de provedor de LLM. O mesmo fato pode existir em usuários diferentes.

Embedder: entrada textual, saída Float32Array normalizada de 384 posições. Produto escalar de vetores unitários equivale à similaridade cosseno; não aplicar similaridade lexical ou distância euclidiana no lugar da regra solicitada.

MemoryStore: API assíncrona por causa da extração, embora a persistência SQLite continue síncrona e transacional. Não manter transação em await do pipeline.

RecalledMemory: id/fact/score, sem user_id de terceiros e sem embedding na borda. score é número calculado, não avaliação textual do modelo.

A memória pode atravessar conversas do mesmo userId; o histórico recente continua vinculado a conversationId. forget não apaga menções em mensagens já persistidas; para testar esquecimento, evitar que o mesmo fato esteja nas últimas mensagens da consulta.

## 6. Fora de escopo

- Reflexão/aprendizado automático e captura automática de toda conversa.
- Novos endpoints de gestão ou ferramentas remember/forget para o LLM: os métodos da Store e integração de recall são o escopo solicitado; exposição HTTP adicional exige revisão explícita.
- Interface visual, vector database externo, extensões SQLite vetoriais e reindexação em outro modelo.
- Modelo de embeddings pago/remoto, GPUs obrigatórias ou migração para Express.
- Autenticação, geração de identidade, autorização real por token e associação/migração de proprietário das conversas legadas.
- Garantia universal de qualidade em português ou em qualquer paráfrase; validar fixture e documentar limitações de all-MiniLM-L6-v2 sem trocar silenciosamente de modelo.
- Exclusão retroativa de menções no histórico, backup ou contexto de turnos já iniciados.

## 7. Decisões e lacunas para o planejamento

1. userId será obrigatório no contrato novo; é identificador fornecido pelo cliente, não autenticação. Filtrar memories por userId não corrige sozinho a falta de controle de acesso a conversationId; não prometer isolamento autenticado do chat.
2. Os únicos arquivos pedidos explicitamente são src/memory/embeddings.ts e src/memory-store.ts, ainda inexistentes. Definir interfaces, domínio e composição respeitando HTTP → Service → Store.
3. A versão ONNX Xenova/all-MiniLM-L6-v2 e 384 dimensões são a referência compatível verificada. Fixar revisão/configuração para que BLOBs antigos não sejam comparados com embeddings de outro espaço.
4. Escolher limites textuais, formato temporal, endian, cache, tolerância numérica e estratégia de inicialização concorrente/deduplicação transacional sem alterar limiares 0.92/0.3.
5. Integrar cancelamento ao recall e à geração sem prometer interrupção instantânea do runtime nativo; descarte de resultado e ausência de efeitos tardios são obrigatórios.
6. A fixture real sem palavras comuns ainda precisa ser calibrada e validada. Candidato documental em inglês: fato “I enjoy jogging.” e consulta “Running makes me happy.”; não foi executado e não há score alegado.
7. Entrada inválida mantém 400; códigos/status de falhas de embedding/Store e limites de carregamento serão definidos nos contratos do planejamento.
8. Nenhuma revisão humana está marcada. O pedido inicial autorizou especificação; `/speckit.plan` autorizou o planejamento documental em 2026-10-27. Tarefas e implementação continuam pendentes.
9. O [plano](./plan.md) define versão/revisão fixas, Float32 little-endian, limites de entrada/tokenização e uma tabela auxiliar memory_metadata para impedir mistura de espaços vetoriais. As cinco colunas solicitadas de memories são preservadas; essas decisões seguem para revisão humana.

## 8. Base documental consultada

Context7: resolve-library-id para @huggingface/transformers selecionou /huggingface/transformers.js, seguido de consulta sobre feature extraction e cache. A documentação confirma mean pooling e normalização L2, além de download inicial/cache local.

A [ficha oficial do modelo ONNX](https://huggingface.co/Xenova/all-MiniLM-L6-v2) apresenta uso de @huggingface/transformers, feature-extraction, pooling mean, normalize true e saída Float32 de 384 dimensões. [Fonte de feature extraction](https://github.com/huggingface/transformers.js/blob/main/packages/transformers/src/pipelines/feature-extraction.js) e [guia Node](https://github.com/huggingface/transformers.js/blob/main/packages/transformers/docs/source/tutorials/node.md) foram retornados pelo Context7.

Essas consultas validam a referência técnica; não são evidência de execução local do modelo ou testes da feature.

## 9. Estado das fases

- Especificação e checklist: preparados.
- Revisão humana: pendente.
- Planejamento e documentos complementares: preparados em 2026-10-27; ver [plano](./plan.md).
- Tarefas: definidas e executadas tecnicamente; revisão humana pendente.
- Implementação, testes rápidos e teste semântico real: concluídos; ver [evidências](./validation.md).
