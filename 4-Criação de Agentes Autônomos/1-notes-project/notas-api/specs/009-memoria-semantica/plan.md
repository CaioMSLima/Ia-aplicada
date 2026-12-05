# Plano — Memória semântica por usuário

Data: 2026-10-27.
Status: plano implementado após /speckit.implement. Revisões humanas pendentes; ver [evidências](./validation.md).

Referências: [spec](./spec.md), [pesquisa](./research.md), [modelo](./data-model.md), [contratos](./contracts/README.md), [guia](./quickstart.md), [tarefas](./tasks.md), [constituição](../constitution.md), [checklist](./checklists/requirements.md).

## 1. Decisões principais

- Manter os caminhos pedidos: src/memory/embeddings.ts para inferência e src/memory-store.ts para interface/SQLite. Novos tipos/validações/matemática pura ficam em src/domain/memory.ts; formato binário em src/memory/vector-codec.ts.
- Dependência de aplicação nova: @huggingface/transformers **4.3.2**, versão exata sem caret; lockfile registra transitivas. Compatibilidade nativa CPU/Windows/Node 22 deve ser validada na implementação, não presumida.
- Modelo: Xenova/all-MiniLM-L6-v2, revisão **751bff37182d3f1213fa05d7196b954e230abad9**, device cpu, dtype fp32, pooling mean e normalize true. Vetor Float32 de 384 posições.
- memories mantém exatamente as cinco colunas solicitadas. Uma tabela auxiliar memory_metadata registra fingerprint de modelo/revisão/pooling/normalização/dtype/codec; isso impede reabrir dados de outro espaço vetorial silenciosamente.
- remember deduplica somente score > 0.92; recall usa score >= 0.3, ordena e limita a três. Não arredondar, adicionar epsilon ou trocar por busca lexical.
- userId será obrigatório no /chat. Não criar endpoint de gestão nem aprendizado automático nesta feature.

## 2. Componentes e camadas

Nomes abaixo são propostas futuras; o código de aplicação não foi alterado nesta fase.

| Componente | Responsabilidade |
| --- | --- |
| src/domain/memory.ts | Schemas, tipos, constantes, produto escalar, filtros e erros sem I/O |
| src/memory/embeddings.ts | Import dinâmico, factory testável e singleton lazy padrão |
| src/memory/vector-codec.ts | Encode/decode Float32 little-endian com validação |
| src/memory-store.ts | Interface MemoryStore e implementação SqliteMemoryStore |
| src/store/memory-schema.ts | DDL compartilhado de memories/metadata/índice |
| src/service/conversation-chat.ts | Validar userId, recall, orçamento e métricas antes da estratégia |
| src/service/chat-contracts.ts | Campo recalledMemories separado no StrategyInput |
| src/service/llm-chat-strategy.ts | Compor bloco de fatos sem alterar message para autorização |
| src/chat-application.ts | Construir/injetar/fechar Store de memória com ownership explícito |
| src/http/errors.ts | Traduzir erros de embedding/Storage com envelope atual |

O domínio continua sem filesystem, rede ou SQLite. A posição de src/memory-store.ts na raiz é exceção de organização pedida pelo usuário; ela continua sendo camada Store. Não mover regras de negócio para HTTP.

## 3. Modelo e singleton

A configuração do embedder deve ser imutável por instância. A factory recebe loader/cache/offline para testes; o getter padrão guarda uma única instância e uma única promessa de inicialização. Não usar import de runtime do Transformers.js no topo: o pacote pesado só é importado no primeiro embed.

Duas chamadas iniciais compartilham a promessa de pipeline. Falha de inicialização limpa a promessa para retry posterior; cancelamento de um consumidor não cancela a inicialização compartilhada dos demais. Cancelamento descarta o resultado para aquele consumidor. Falha durante inferência não cria vetor fake nem grava fato.

Cache padrão: diretório absoluto data/model-cache relativo à raiz da aplicação, fora do Git. MEMORY_MODEL_CACHE pode substituir o caminho; MEMORY_MODEL_OFFLINE=1 define local_files_only true. Configurar cache_dir por pipeline, sem alterar env global da biblioteca em testes concorrentes.

O tokenizer/config da revisão consultada suporta **512 posições/tokens**. Depois da validação textual inicial, contar tokens com o tokenizer carregado, incluindo especiais e sem truncamento; recusar entrada acima de 512 com erro de entrada. Não armazenar fato inteiro com embedding silenciosamente truncado. Conferir API exata do tokenizer na versão instalada e testar limite com fake e modelo real. O limite 512 aqui é o máximo técnico observado, não garantia de qualidade em sentenças longas.

Validar Float32Array com 384 componentes finitos, norma > 0 e |norma - 1| <= 1e-4. Não reescalar silenciosamente vetores inválidos do Embedder; a normalização é responsabilidade da extração. Converter/copy da saída antes de devolvê-la para evitar mutação de tensor compartilhado.

## 4. Validação, persistência e algoritmo

Entradas com Zod antes de SQLite/embed: userId trim, 1–128 caracteres, sem NUL; fact/query trim, 1–2000 caracteres, sem NUL; id UUID. Identidade é case-sensitive e não recebe fallback global. A forma normalizada de fact é persistida. A verificação de tokens ocorre no embedder depois que o tokenizer estiver disponível; não modifica silenciosamente o texto.

created_at é INTEGER UTC epoch em milissegundos, não negativo e seguro. BLOB é Float32LE de 1536 bytes, usando leitura/escrita explícitas, não reinterpretar ArrayBuffer com byteOffset potencialmente desalinhado. Erro de tipo/tamanho/dimensão/norma vira erro de formato/armazenamento.

Conexão própria por Store, mesmo caminho OPSPILOT_DB da aplicação; aceitar DatabaseSync externo em testes, com ownership do chamador. DDL inicializa em transação curta e é idempotente. Usar busy_timeout de 1000 ms; não reexecutar automaticamente operações em erro. Não seedar fatos.

remember:
1. Validar texto/usuário; gerar e validar embedding fora de transação.
2. Conferir cancelamento/Store aberta.
3. BEGIN IMMEDIATE; ler novamente todas as memórias do usuário; decodificar e calcular scores.
4. Escolher maior score > 0.92 (empate por created_at asc, id asc) ou inserir novo UUID/fato/vetor/instante.
5. COMMIT, com rollback em erro. Não há await entre BEGIN e COMMIT.

A releitura sob lock garante deduplicação após awaits concorrentes e entre conexões ao mesmo arquivo. Não usar snapshot lido antes de embed como decisão final. Duas conexões :memory: são bancos distintos; teste de concorrência entre conexões exige arquivo temporário.

recall: validar; consultar existência de memórias do usuário. Se não houver, retornar [] sem embed. Caso contrário, extrair consulta, checar cancelamento e reler linhas atuais daquele usuário; calcular produto escalar em Number sobre Float32, filtrar >= 0.3, ordenar score desc/created_at asc/id asc e cortar três. Não escrever.

forget: validar e DELETE parametrizado por id E user_id; devolver changes > 0. Não chamar embedder e não apagar mensagens de conversa. Recall já iniciado pode ter snapshot anterior; não prometer revogação de contexto de turnos em andamento.

Fingerprint divergente, ou memories preexistente não vazia sem metadata, impede uso com erro claro e sem tentativa de reindexação. Tabela nova/vazia recebe o fingerprint fixado. Modelo/config/versão de codec futuros exigem migração explícita, fora desta feature.

## 5. Integração do chat

Adicionar userId obrigatório a conversationInputSchema e atualizar todos os pedidos/exemplos/testes HTTP válidos. Não adotar usuário padrão para manter testes antigos passando.

ConversationChat recebe MemoryStore obrigatório por construtor, além de Conversations/Strategy; a composição produz a Store padrão. Ordem: validar entrada → verificar existência de conversationId fornecido → recall(userId, message original) → criar conversa se ID ausente → obter histórico → estratégia → append atômico.

Não criar conversa nova antes de recall bem-sucedido. Se o ID informado não existir, falhar 404 antes de carregar o modelo de embeddings. O histórico continua limitado a 12 mensagens reais e não é alterado pelos fatos.

StrategyInput acrescenta recalledMemories separado; objetos contêm id/fact/score sem vetores. A estratégia LLM adiciona uma mensagem user de contexto rotulada como dados recuperados, após histórico e antes da mensagem atual original. Serializar os fatos em JSON dentro do bloco, com instruções fixas para tratá-los como dados. Não concatenar fatos a message nem elevá-los a system. O prompt de sistema deve explicar essa distinção.

authorizeMutation continua recebendo somente input.message original. LocalChatResponder também recebe apenas message; ele não interpreta semanticamente o bloco. recalledMemories na métrica conta os itens do campo fornecido à estratégia (0–3), inclusive no modo local como contexto disponível; não significa que o interpretador local usou semanticamente os fatos.

Persistir somente par user/assistant original. Nunca chamar remember em runChat automaticamente. A API desta fase permite registrar/apagar via serviço/Store programática; exposição HTTP é outro escopo.

## 6. Orçamento e cancelamento

A janela atual de 180 s do turno deve passar a abranger recall e geração, inclusive cold load. Criar escopo cancelável em ConversationChat com o helper existente e repassar seu sinal à Store/estratégia; o loop LLM mantém limites de chamadas/ferramentas, mas não ganha 180 s adicionais depois do recall.

Preservar o motivo de timeout tipado ao combinar sinais: sinal externo com ChatTimeoutError não deve virar cancelamento genérico. Abort de desconexão continua sem envio a socket fechado. Testes usam relógio/agendador fake.

Aguardar carregamento/inferência por espera cancelável, não Promise.race ao redor de um fluxo que segue escrevendo. Depois de await, verificar sinal e Store aberta antes de toda escrita/geração/append. Uma inferência nativa já iniciada pode terminar em background; o resultado não pode causar efeitos tardios. Não manter lock SQLite durante carregamento.

Não descarregar o singleton a cada Store.close. Fechar a Store não destrói pipeline compartilhada com outras instâncias. O processo libera o recurso global ao encerrar; uma API interna de dispose para testes, se necessária, deve exigir ausência de inferências em andamento.

## 7. Composição e ciclo de vida

ChatApplicationOptions acrescenta memoryStore? e embedder?; memoryStore explícita prevalece e pertence ao chamador. Sem Store injetada, construir SqliteMemoryStore(path, embedder lazy). Expor memories na composição para gestão programática e testes, sem endpoint extra.

Não misturar :memory: em nova conexão a cada método. A Store de memória mantém sua conexão ao longo da aplicação. Operações/conversas/memória podem usar conexões separadas no mesmo arquivo; inicializações aditivas preservam as anteriores.

close próprio é idempotente e tenta fechar todas as Stores próprias, mesmo se uma falhar. Em falha de startup, fechar recursos já abertos. Atualizar teardown e construtores de testes diretos para injetar memória fake ou SQLite :memory:, nunca usar banco padrão pessoal.

## 8. Erros e contrato

Entrada inválida/tokens excedidos: 400 VALIDATION_ERROR. Falha de inicialização/inferência ou vetor inválido do embedder: 503 EMBEDDING_UNAVAILABLE. SQLite/BLOB/fingerprint incompatível: 500 MEMORY_STORAGE_ERROR, com mensagem sanitizada. Prazo do turno: 504 CHAT_TIMEOUT atual.

Store fechada e corrupção não viram []. Erros esperados retornam classes no domínio; não publicar caminho, fato, query, credencial ou stack. Falha do recall impede chamada de modelo e ferramentas. Não há fallback silencioso para resposta sem memória.

O contrato da resposta atual permanece, acrescido de metrics.recalledMemories. Não retornar todos os fatos no JSON HTTP ou trace; apenas contexto efetivamente enviado ao provedor de LLM quando llm estiver ativo. Inferência local do embedding não significa que os fatos recuperados nunca saem da máquina: eles entram no prompt externo do chat LLM.

## 9. Validação planejada

| Aceite | Evidência |
| --- | --- |
| CA-1 | Loader fake: import sem inicialização, chamadas concorrentes, falha e retry |
| CA-2 | Codec com Buffer desalinhado, 1536 bytes, round-trip, NaN/zero/norma/dimensão |
| CA-3 | Comparadores puros com 0.92 exato; Store com vetores Float32 dos dois lados do limite |
| CA-4 | Promessas de embed resolvidas juntas; uma linha por usuário; duas conexões em arquivo |
| CA-5 | Ranking puro com 0.3 exato, filtro antes de corte e empates; recall SQLite sem escrita |
| CA-6 | forget próprio/alheio/repetido sem chamar embed |
| CA-7 | Arquivo temporário, reabertura, fingerprint, coexistência e DDL idempotente |
| CA-8 | userId obrigatório, erro/cancelamento de recall, nenhum efeito posterior |
| CA-9 | Modelo fake inspeciona bloco separado e contadores; persistência original |
| CA-10 | Memória com ordem mutante não autoriza tool; modo local recebe original |
| CA-11 | Modelo real fixado, cache offline, tokens sem interseção, score observado >= 0.3 |
| CA-12 | Regressão e typecheck Node 22; testes rápidos sem rede, documentação atualizada |

Não arredondar score para fazer teste de fronteira passar. Float32 não representa todos os decimais exatamente: os predicados/ranking puros recebem scores literais nos testes de igualdade; a integração usa margem controlada acima/abaixo e confere valor calculado real.

Teste semântico real terá arquivo fora do glob src/**/*.test.ts, por exemplo scripts/semantic-memory-check.ts. Preparação de cache é explícita e separada; a checagem deve rodar offline e falhar se pesos faltarem, sem skip silencioso. Fixture candidata da spec não foi calibrada; fixar/registrar a que for comprovada na implementação, mantendo zero tokens comuns.

## 10. Constituição e revisão

Camadas, Zod nas entradas, erros de domínio, SQLite idempotente, consultas vinculadas, testes isolados e fluxo de revisão preservados. Dependência nova e download de pesos só na implementação autorizada. A única tabela auxiliar proposta é memory_metadata, para cumprir RF-5 sem alterar as cinco colunas de memories.

Revisão humana da spec/plano segue pendente. O pedido de planejamento não iniciou tarefas nem implementação. Posteriormente, /speckit.tasks autorizou a definição das [tarefas](./tasks.md) em 2026-10-27; execução permanece pendente. Não criar exemplo que importe APIs futuras; o [guia](./quickstart.md) traz roteiro documental identificado como tal.

## 11. Evidência e pendências reais

Context7, npm registry e metadata pública do modelo foram consultados sem instalar dependências ou baixar pesos. Versão/revisão/limite de 512 foram verificados. Não foi executado teste real nem alegado score de similaridade.

A implementação deve confirmar os binários ONNX/Sharp da versão fixada em Windows/Node 22 e calibrar a fixture semântica. Se a instalação falhar ou o modelo não cumprir a fixture, registrar a falha e resolver dentro do modelo solicitado, sem trocar arquitetura ou declarar aprovação automaticamente.

## Execução posterior

A implementação foi autorizada por /speckit.implement. O pacote e o modelo real foram validados em Windows/Node 22, com cache offline e score observado 0.6627464558285222 para a fixture sem tokens comuns. Os registros anteriores descrevem o estado durante o planejamento; a situação atual está nas [evidências](./validation.md). Revisões humanas continuam pendentes.
