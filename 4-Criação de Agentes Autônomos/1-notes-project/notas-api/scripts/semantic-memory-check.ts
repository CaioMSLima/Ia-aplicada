import assert from "node:assert/strict";
import { createEmbedder, MODEL, REVISION } from "../src/memory/embeddings.js";
import { SqliteMemoryStore } from "../src/memory-store.js";
import { ValidationError } from "../src/domain/errors.js";
const fact = "I enjoy jogging.";
const query = "Running makes me happy.";
const tokens = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\p{N}]+/gu));
assert.deepEqual([...tokens(fact)].filter(t => tokens(query).has(t)), []);
const embedder = createEmbedder({ offline: true });
const store = new SqliteMemoryStore(":memory:", embedder);
try {
  const saved = await store.remember("semantic-fixture", fact);
  const results = await store.recall("semantic-fixture", query);
  assert.ok(results.some(row => row.id === saved.id && row.score >= 0.3));
  await embedder.embed("a ".repeat(510).trim()); // 510 words + CLS/SEP = 512 tokens.
  await assert.rejects(embedder.embed("a ".repeat(511).trim()), error => error instanceof ValidationError && error.details.some(d => d.message.includes("512 tokens")));
  const result = results.find(row => row.id === saved.id)!;
  console.log(JSON.stringify({ model: MODEL, revision: REVISION, node: process.version, offline: true,
    fact, query, sharedTokens: [], score: result.score, dimensions: 384, tokenLimitChecked: true }));
} finally { store.close(); }
