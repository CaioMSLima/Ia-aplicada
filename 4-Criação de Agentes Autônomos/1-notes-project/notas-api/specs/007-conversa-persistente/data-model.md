# Modelo de dados — Conversa persistente

Status: implementado; SQLite validado com testes isolados.
Referências: [spec](./spec.md), [plano](./plan.md), [contratos](./contracts/README.md), [pesquisa](./research.md).

## Conversa e mensagem

Conversation: id UUID e createdAt ISO-8601 UTC. Criada antes da geração; pode permanecer vazia após falha.

StoredMessage: seq inteiro positivo seguro, id UUID, conversationId UUID, role user ou assistant, content não vazio após trim e createdAt ISO-8601 UTC. Preservar o texto original da resposta; trim serve apenas para verificar vazio. message do usuário mantém normalização atual trim e tamanho de 1 a 2000 caracteres. Não aplicar limite de 2000 à resposta do assistente.

A sequência é interna ao banco, global, e não precisa ser contígua. Ordem relativa dentro de cada conversa é crescente. Não expor seq como identidade HTTP.

## Esquema aditivo proposto

DDL implementado em [conversation-schema.ts](../../src/store/conversation-schema.ts):

~~~sql
CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY NOT NULL CHECK (length(trim(id)) > 0),
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS messages (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE CHECK (length(trim(id)) > 0),
  conversation_id TEXT NOT NULL REFERENCES conversations(id),
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL CHECK (length(trim(content)) > 0),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS messages_conversation_seq
  ON messages (conversation_id, seq);
~~~

UUID e formato de data validados nos schemas de domínio, inclusive no mapeamento das linhas. CHECK restringe o domínio fechado role; foreign_keys = ON em cada conexão. Inicializar o conjunto de DDL dentro de transação curta e fechar conexão própria se a inicialização falhar.

Não modificar tabelas ou seeds de operações. A primeira abertura de um arquivo existente cria apenas as novas estruturas. Reaberturas preservam todos os dados.

## Leitura da janela

Primeiro consultar conversations por id: ausência lança ConversationNotFoundError; existência sem mensagens retorna [].

~~~sql
SELECT seq, id, conversation_id, role, content, created_at
FROM messages
WHERE conversation_id = ?
ORDER BY seq DESC
LIMIT ?;
~~~

Vincular id e limite; inverter o array retornado para obter ordem cronológica. lastMessages aceita inteiro seguro maior que zero; serviço utiliza a constante 12. Limitar contexto nunca remove registros.

## Turno atômico

append recebe exatamente uma mensagem user e uma assistant. Validar a tupla completa e a conversa antes de inserir; gerar UUIDs e timestamps pela Store com dependências opcionais de relógio/ID para testes.

BEGIN IMMEDIATE → INSERT user → INSERT assistant → COMMIT. Erro após início da transação → ROLLBACK → ConversationStorageError. Não incluir criação ou geração de resposta na transação do par. Existência verificada novamente no append; não há exclusão de conversas nesta feature.

## Contexto e métrica

StrategyInput contém message e history (lista role/content). composeMessages produz até 12 mensagens anteriores seguidas do user atual. Não há instruções de sistema atuais. metrics.historyMessages é obtido do tamanho da janela antes da chamada à estratégia, sem o turno atual. Sequência esperada de métricas: 0, 2, 4, 6, 8, 10, 12, 12...

## Validação e estados

Corpo HTTP estrito: message válida e conversationId UUID opcional; null não equivale a ausência. Invalidade gera ValidationError existente.

Estados observáveis: inexistente → criada vazia → turnos completos. Falha de geração mantém estado anterior (ou vazia recém-criada). Falha de append reverte todo o par. Falha no envio HTTP após commit não desfaz dados e retry pode duplicar turno, conforme escopo.
