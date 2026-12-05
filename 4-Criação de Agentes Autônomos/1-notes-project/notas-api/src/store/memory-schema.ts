export const MEMORY_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS memories (
    id TEXT PRIMARY KEY NOT NULL CHECK(length(trim(id)) > 0),
    user_id TEXT NOT NULL CHECK(length(trim(user_id)) BETWEEN 1 AND 128),
    fact TEXT NOT NULL CHECK(length(trim(fact)) BETWEEN 1 AND 2000),
    embedding BLOB NOT NULL CHECK(typeof(embedding) = 'blob' AND length(embedding) = 1536),
    created_at INTEGER NOT NULL CHECK(typeof(created_at) = 'integer' AND created_at >= 0)
  )`,
  "CREATE INDEX IF NOT EXISTS memories_user_created ON memories(user_id, created_at, id)",
  "CREATE TABLE IF NOT EXISTS memory_metadata (singleton INTEGER PRIMARY KEY CHECK(singleton = 1), fingerprint TEXT NOT NULL)",
];
