# Modelo de dados — Memória semântica

Status: implementado; revisão humana pendente. Referências: [spec](./spec.md), [plano](./plan.md), [contratos](./contracts/README.md), [pesquisa](./research.md).

## Entrada e tipos

userId: string trim de 1–128 caracteres, case-sensitive e sem NUL.
fact/query: string trim de 1–2000 caracteres, sem NUL. Rejeitar conteúdo que ultrapasse 512 tokens incluindo especiais; não truncar silenciosamente.
id: UUID. createdAt: inteiro UTC epoch milliseconds não negativo e <= Number.MAX_SAFE_INTEGER.

Embedder produz Float32Array(384) com componentes finitos, norma positiva e diferença de 1 <= 1e-4. Dot soma todos os 384 produtos em Number; exigir dimensões iguais, sem Math.min ou truncamento de vetor.

Memory interna: id, userId, fact, embedding, createdAt. RecalledMemory pública ao serviço: id/fact/score. RememberResult: id/stored. ForgetResult: boolean.

## DDL aditivo documental

~~~sql
CREATE TABLE IF NOT EXISTS memories (
  id TEXT PRIMARY KEY NOT NULL CHECK (length(trim(id)) > 0),
  user_id TEXT NOT NULL CHECK (length(trim(user_id)) BETWEEN 1 AND 128),
  fact TEXT NOT NULL CHECK (length(trim(fact)) BETWEEN 1 AND 2000),
  embedding BLOB NOT NULL CHECK (typeof(embedding) = 'blob' AND length(embedding) = 1536),
  created_at INTEGER NOT NULL CHECK (typeof(created_at) = 'integer' AND created_at >= 0)
);
CREATE INDEX IF NOT EXISTS memories_user_created
  ON memories (user_id, created_at, id);
CREATE TABLE IF NOT EXISTS memory_metadata (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  fingerprint TEXT NOT NULL
);
~~~

Domínio valida UUID, NUL, limites JS e conteúdo; constraints complementam defesa do banco. SQLite length conta caracteres de forma diferente de string.length JS; a entrada do serviço é a regra contratual, não depender só do CHECK.

A tabela memories conserva as cinco colunas pedidas; metadata é estrutura auxiliar de compatibilidade. Fingerprint inclui modelo, revisão, versão do pacote, fp32/cpu, mean, normalize true, dimensão e codec Float32LE v1. Fixar serialização determinística do fingerprint no código. Divergência ou tabela populated sem fingerprint gera erro, sem reindexação implícita.

## BLOB

Buffer.alloc(1536), escrever 384 valores com writeFloatLE e ler com readFloatLE em offsets i*4. Copiar para Float32Array novo ao decodificar. Isso evita assumir alinhamento de byteOffset. Validar comprimento, finitude e norma depois de decodificar, inclusive dados escritos por acesso externo ao banco.

O vetor armazenado é a representação efetivamente usada no cálculo; tolerância de norma não altera thresholds ou scores. Não arredondar para 2 casas, não somar epsilon a 0.92/0.3 e não misturar embeddings fp32/q8 de versões diferentes.

## Consultas e concorrência

Filtrar todas as leituras por user_id com parâmetros vinculados. Ranking: score DESC, createdAt ASC, id ASC. Critério de duplicata: maior candidato cujo score > 0.92. Recall: filtrar >= 0.3, ordenar e slice(0, 3).

remember calcula embedding fora do lock e depois usa BEGIN IMMEDIATE para reler, deduplicar e inserir atomicamente. Dentro da transação não existe await. Duplicate não altera created_at/fact/embedding. Em erro, rollback; busy após 1000 ms vira MemoryStorageError sem retry automático.

forget executa DELETE WHERE id = ? AND user_id = ?. Repetir/id alheio retorna false e não carrega modelo. Caso vazio, recall retorna [] antes de inicializar o pipeline; não é erro ou write.

## Contexto do chat

StrategyInput recebe recalledMemories separado de message/history. Compor sistema operacional, até 12 mensagens reais, bloco user rotulado como fatos recuperados (quando houver) e mensagem atual original. Não persistir o bloco em messages. Preservar os papéis históricos.

historyMessages conta somente mensagens anteriores. recalledMemories conta 0–3 fatos fornecidos no campo da estratégia, mesmo que local só execute o comando original. Não expor embedding nem lista de fatos automaticamente no JSON HTTP.

Não há vínculo novo entre userId e conversations; identidade autenticada e migração de proprietário seguem fora do escopo. Isolamento garantido aqui é o filtro de MemoryStore por userId.
