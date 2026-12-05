export const CONVERSATION_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY NOT NULL CHECK (length(trim(id)) > 0),
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS messages (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    id TEXT NOT NULL UNIQUE CHECK (length(trim(id)) > 0),
    conversation_id TEXT NOT NULL REFERENCES conversations(id),
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL CHECK (length(trim(content)) > 0),
    created_at TEXT NOT NULL
  )`,
  "CREATE INDEX IF NOT EXISTS messages_conversation_seq ON messages (conversation_id, seq)",
  `CREATE TABLE IF NOT EXISTS conversation_summaries (
    conversation_id TEXT PRIMARY KEY NOT NULL REFERENCES conversations(id) CHECK(length(trim(conversation_id)) > 0),
    summary TEXT NOT NULL CHECK(length(trim(summary)) BETWEEN 1 AND 600),
    through_seq INTEGER NOT NULL REFERENCES messages(seq) CHECK(typeof(through_seq) = 'integer' AND through_seq > 0),
    revision INTEGER NOT NULL CHECK(typeof(revision) = 'integer' AND revision > 0),
    updated_at TEXT NOT NULL CHECK(length(trim(updated_at)) > 0)
  )`,
] as const;
