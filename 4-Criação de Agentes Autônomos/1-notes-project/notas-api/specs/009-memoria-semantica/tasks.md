# Tarefas — Memória semântica por usuário

Data: 2026-10-27.
Status: implementação e validação técnica concluídas após /speckit.implement. Revisões humanas pendentes.

Referências: [spec](./spec.md), [plano](./plan.md), [pesquisa](./research.md), [dados](./data-model.md), [contratos](./contracts/README.md), [guia](./quickstart.md), [checklist](./checklists/requirements.md), [constituição](../constitution.md).

## Regras de execução

Checkbox marcado representa execução técnica registrada nas [evidências](./validation.md). Não marcar revisão humana por execução técnica. Preservar alterações anteriores e não ler .env. Usar Node 22, TypeScript ESM strict, Zod nas entradas e node:http. Confirmar documentação atual via Context7 ao implementar APIs do pacote. Não criar endpoints/ferramentas de gestão nem aprendizado automático.

As tarefas seguem ordem de dependência; itens da mesma etapa podem ser executados independentemente somente quando indicado. Este documento não solicita delegação a agentes.

## 1. Preparação e contratos

- [ ] T001 Registrar revisão humana da especificação e do plano quando efetivamente fornecida, incluindo decisões de userId obrigatório e memory_metadata; não inferir aprovação deste checklist.
- [x] T002 Conferir estado do Git e ambiente Node 22; registrar baseline de testes/typecheck sem alterar trabalho preexistente nem usar banco pessoal.
- [x] T003 Fixar @huggingface/transformers 4.3.2 no package.json e lockfile; verificar instalação/import e binários CPU ONNX/Sharp em Windows/Node 22 sem baixar pesos durante import. Registrar falhas reais, sem substituir modelo/pacote silenciosamente.
- [x] T004 Criar tipos, schemas, erros e matemática pura em [src/domain/memory.ts](../../src/domain/memory.ts) conforme contratos: userId 1–128, fact/query 1–2000, trim/sem NUL, UUID, vetor Float32 de 384 componentes finitos e norma dentro de 1e-4. Definir filtros literais > 0.92 e >= 0.3 e desempates estáveis.
- [x] T005 Testar T004: entradas inválidas, dimensão/NaN/zero/norma, produto escalar, igualdade exata dos limiares em predicados puros, filtro antes de top-3 e empates. Não adicionar epsilon ou arredondar comparações. (CA-2, CA-3, CA-5)

Dependências: T003 e T004 dependem de T002; T005 depende de T004. A confirmação humana T001 permanece explícita no fluxo de fases.

## 2. Embeddings e formato binário

- [x] T006 Implementar factory testável e singleton lazy em [src/memory/embeddings.ts](../../src/memory/embeddings.ts): import dinâmico, pipeline feature-extraction, modelo Xenova/all-MiniLM-L6-v2, revisão 751bff37182d3f1213fa05d7196b954e230abad9, cpu/fp32, pooling mean e normalize true. Compartilhar promessa concorrente e permitir retry de inicialização falha.
- [x] T007 Implementar cache absoluto, MEMORY_MODEL_CACHE e MEMORY_MODEL_OFFLINE=1 por instância; ignorar cache no Git. Contar tokens incluindo especiais sem truncamento e rejeitar mais de 512, conferindo API do tokenizer instalado. Copiar/validar saída; respeitar cancelamento do consumidor sem cancelar loader compartilhado.
- [x] T008 Testar com loader/tokenizer fake: import/startup sem carregar modelo, primeira carga única, concorrência, retry, parâmetros fixados, limite de tokens, cancelamento individual e vetor inválido. Suíte rápida não deve importar runtime pesado nem acessar rede. (CA-1, CA-2)
- [x] T009 Criar codec em [src/memory/vector-codec.ts](../../src/memory/vector-codec.ts), Float32 little-endian com leitura/escrita explícitas e BLOB de 1536 bytes. Testar round-trip, Buffer desalinhado, tipo/tamanho inválido e conteúdo corrompido. (CA-2)

Dependências: T006–T008 após T003/T004; T009 após T004 e independente do carregamento real.

## 3. Store SQLite e operações

- [x] T010 Criar DDL idempotente em [src/store/memory-schema.ts](../../src/store/memory-schema.ts): cinco colunas de memories, índice por usuário/instante/id e memory_metadata com fingerprint. Validar compatibilidade na abertura; rejeitar dados não vazios sem metadata ou configuração divergente, sem migração implícita.
- [x] T011 Implementar interface MemoryStore/SqliteMemoryStore em [src/memory-store.ts](../../src/memory-store.ts), injeção de Embedder/relógio/UUID, conexão persistente por instância, busy_timeout 1000 ms, ownership e close idempotente. Validar antes de I/O/embed e sanitizar erros.
- [x] T012 Implementar remember: gerar embedding fora da transação, verificar sinal/Store aberta, BEGIN IMMEDIATE, reler dados do usuário, selecionar melhor duplicata > 0.92 ou inserir, commit/rollback sem await dentro da transação. Duplicata retorna ID existente sem atualizar registro.
- [x] T013 Implementar recall: conjunto vazio retorna [] sem modelo; caso contrário extrair consulta e reler registros após await, calcular scores, filtrar >= 0.3, ordenar/desempatar e retornar top-3 sem writes.
- [x] T014 Implementar forget parametrizado por id E user_id, retornando boolean e sem chamar embedder ou apagar histórico.
- [x] T015 Testar SQLite :memory: com vetores fake normalizados: CRUD, dedup, isolamento, ranking, empates, limites com margens Float32 verificadas, ausência de escritas no recall, forget próprio/alheio/repetido, cancelamento e Store fechada. (CA-2 a CA-6)
- [x] T016 Testar arquivo temporário: reabertura, DDL repetido, coexistência com tabelas atuais, fingerprint/corrupção, rollback e dedup concorrente após awaits, inclusive duas conexões ao mesmo arquivo. Fechar/remover somente recursos temporários criados pelo teste. (CA-4, CA-7)

Dependências: T010/T011 após T004/T009; T012–T014 após T006/T007/T011; T015/T016 validam essas operações. Nenhum teste usa banco pessoal.

## 4. Integração do turno e do prompt

- [x] T017 Acrescentar userId obrigatório ao schema de entrada e recalledMemories separado ao StrategyInput em [src/service/chat-contracts.ts](../../src/service/chat-contracts.ts). Atualizar construtores/fakes e requisições válidas existentes; não introduzir usuário padrão.
- [x] T018 Integrar MemoryStore em [src/service/conversation-chat.ts](../../src/service/conversation-chat.ts): validar → conferir conversationId existente → recall da mensagem original → criar conversa se necessário → histórico de 12 → estratégia → append atômico. Expor metrics.recalledMemories 0–3 preservando historyMessages e demais métricas.
- [x] T019 Estender orçamento atual de 180 s para recall mais geração com helper cancelável existente; preservar ChatTimeoutError ao combinar sinais e evitar novo orçamento completo após recall. Conferir sinais após awaits e antes de efeitos; descartar resultados nativos tardios.
- [x] T020 Compor fatos como bloco JSON de dados em mensagem user separada, entre histórico e mensagem atual, em [src/service/llm-chat-strategy.ts](../../src/service/llm-chat-strategy.ts). Orientar interpretação no sistema; manter authorizeMutation e modo local usando exclusivamente message original. Persistir somente mensagens originais; não chamar remember automaticamente.
- [x] T021 Compor/injetar/expor memories em [src/chat-application.ts](../../src/chat-application.ts), respeitando precedência de memoryStore explícita e ownership. Fechar todas as Stores próprias mesmo em falhas; liberar recursos parciais de startup e adaptar teardown.
- [x] T022 Traduzir erros nas bordas HTTP existentes: entrada/tokens 400, embedding 503 EMBEDDING_UNAVAILABLE, Store/BLOB/fingerprint 500 MEMORY_STORAGE_ERROR e timeout 504 atual. Não expor caminhos/fatos/stack nem converter falhas em recall vazio.
- [x] T023 Testar HTTP/serviço com fake: userId inválido sem efeitos, conversationId desconhecido antes do embed, recall falho sem geração/ferramentas/par de mensagens, métricas, histórico e mensagem atual única, ausência de criação de conversa em falha de recall. (CA-8, CA-9)
- [x] T024 Testar prompt e política: memória contendo ordem mutante não autoriza ferramenta; local recebe comando original; fatos não entram como system, vetor ou histórico persistido; nenhum aprendizado automático. (CA-9, CA-10)
- [x] T025 Testar relógio/agendador fake: orçamento compartilhado, cancelamento durante carga/inferência/geração, motivo de timeout preservado, resultados tardios sem writes/tools e ownership/fechamento mesmo em erro. (CA-8)

Dependências: T017 após T004; T018–T022 após contratos e Store; T023–T025 após integração. Atualizar testes anteriores conforme contrato obrigatório, preservando sua cobertura.

## 5. Aceite semântico e documentação

- [x] T026 Criar script explícito de preparação de cache em [scripts/prepare-memory-model.ts](../../scripts/prepare-memory-model.ts) e comando documentado; download somente nessa preparação ou primeiro uso autorizado, nunca no startup/testes rápidos.
- [x] T027 Criar checagem real em [scripts/semantic-memory-check.ts](../../scripts/semantic-memory-check.ts), fora do glob da suíte rápida. Usar modelo/revisão fixados, cache offline e SQLite :memory: real; falhar por pesos ausentes em vez de skip.
- [x] T028 Executar/calibrar fixture sem palavras comuns, verificar interseção vazia de tokens normalizados e fato presente no top-3 com score >= 0.3. Começar pela candidata da spec, sem presumir aprovação; registrar fixture, score observado, versões e comando. Verificar também limite real de tokens. Fake não satisfaz este aceite. (CA-11)
- [x] T029 Atualizar [README.md](../../README.md) e [quickstart.md](./quickstart.md): instalação/cache/offline, userId obrigatório, remember/recall/forget programáticos, métricas, limiares e comandos reais. Explicar ausência de captura automática, limites linguísticos, userId sem autenticação, forget sem apagar histórico e fatos recuperados enviados ao provedor no modo LLM.
- [x] T030 Executar suíte rápida sem rede/credenciais e typecheck em Node 22, regressão de conversas/ferramentas e checagem semântica separada. Registrar resultados efetivos; teste real indisponível permanece pendente e impede declarar CA-11 atendido. (CA-12)
- [x] T031 Atualizar estado e evidências dos artefatos/checklist com comandos/resultados e limitações reais, sem marcar revisão humana automaticamente. Solicitar revisão final do resultado implementado.

Dependências: T026/T027 após embeddings e Store; T028 após cache preparado; T029 após integração; T030 após todas as alterações; T031 após validação.

## Rastreabilidade

| Critério | Tarefas principais |
| --- | --- |
| CA-1 | T006–T008 |
| CA-2 | T004, T005, T008, T009, T015 |
| CA-3 | T005, T012, T015 |
| CA-4 | T012, T016 |
| CA-5 | T005, T013, T015 |
| CA-6 | T014, T015 |
| CA-7 | T010, T011, T016 |
| CA-8 | T018, T019, T022, T023, T025 |
| CA-9 | T017, T018, T020, T023, T024 |
| CA-10 | T020, T024 |
| CA-11 | T026–T028 |
| CA-12 | T002, T029–T031 |

## Estado desta fase

30 tarefas técnicas concluídas; T001 e todas as revisões humanas permanecem pendentes. A autorização de /speckit.implement foi usada para executar esta fase, sem registrar aprovação humana retroativa. Baseline anterior disponível: 154 testes na feature 008; a primeira checagem desta implementação mostrou os pontos esperados de adaptação do contrato. Evidência final: 173 testes passaram e teste semântico real offline aprovado; ver [validação](./validation.md).
