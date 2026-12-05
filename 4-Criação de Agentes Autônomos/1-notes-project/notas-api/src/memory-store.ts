import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { ValidationError } from "./domain/errors.js";
import { validate } from "./domain/validate.js";
import { userIdSchema, memoryTextSchema, MemoryStorageError, EmbeddingUnavailableError, validVector, dot,
  duplicateScore, rank, topMemories, type Embedder, type MemoryOptions, type RecalledMemory, type RememberResult } from "./domain/memory.js";
import { getEmbedder, waitFor } from "./memory/embeddings.js";
import { encodeVector, decodeVector } from "./memory/vector-codec.js";
import { MEMORY_SCHEMA } from "./store/memory-schema.js";
export type { Embedder, MemoryOptions, RecalledMemory, RememberResult } from "./domain/memory.js";
export interface StoredMemory { id: string; fact: string; createdAt: number }
export interface MemoryStore {
  remember(userId: string, fact: string, options?: MemoryOptions): Promise<RememberResult>;
  recall(userId: string, query: string, options?: MemoryOptions): Promise<RecalledMemory[]>;
  forget(userId: string, id: string, options?: MemoryOptions): Promise<boolean>;
  list(userId: string): StoredMemory[];
  consolidate(userId: string, sourceIds: string[], summary: string, options?: MemoryOptions): Promise<RememberResult>;
  close(): void;
}
interface StoreOptions { now?: () => number; id?: () => string }
export class SqliteMemoryStore implements MemoryStore {
  readonly #db: DatabaseSync;
  readonly #owned: boolean;
  #closed = false;
  constructor(source: string | DatabaseSync = process.env.OPSPILOT_DB ?? "./data/opspilot.db",
    private readonly embedder: Embedder = getEmbedder(), private readonly options: StoreOptions = {}) {
    this.#owned = typeof source === "string";
    if (typeof source === "string") validate(z.string().min(1).refine(s => s.trim().length > 0 && !s.includes("\0")), source);
    try {
      if (typeof source === "string") {
        if (source !== ":memory:") mkdirSync(dirname(source), { recursive: true });
        this.#db = new DatabaseSync(source);
      } else this.#db = source;
    } catch (error) { throw new MemoryStorageError(error); }
    try {
      this.#db.exec("PRAGMA busy_timeout = 1000");
      this.transaction(() => {
        for (const statement of MEMORY_SCHEMA) this.#db.exec(statement);
        const meta = this.#db.prepare("SELECT fingerprint FROM memory_metadata WHERE singleton = 1").get();
        if (meta && meta.fingerprint !== embedder.fingerprint) throw new Error("Espaço vetorial incompatível.");
        if (!meta) {
          if (this.#db.prepare("SELECT id FROM memories LIMIT 1").get()) throw new Error("Metadados ausentes.");
          this.#db.prepare("INSERT INTO memory_metadata VALUES (1, ?)").run(embedder.fingerprint);
        }
      });
    } catch (error) { if (this.#owned) this.#db.close(); throw new MemoryStorageError(error); }
  }
  private read<T>(operation: () => T): T {
    try { if (this.#closed) throw new Error("Store fechada."); return operation(); }
    catch (error) { throw error instanceof MemoryStorageError ? error : new MemoryStorageError(error); }
  }
  private transaction<T>(operation: () => T): T {
    this.#db.exec("BEGIN IMMEDIATE");
    try { const result = operation(); this.#db.exec("COMMIT"); return result; }
    catch (error) { this.#db.exec("ROLLBACK"); throw error; }
  }
  private all(userId: string) {
    return this.#db.prepare("SELECT id, fact, embedding, created_at FROM memories WHERE user_id = ?").all(userId).map(row => ({
      id: z.uuid().parse(row.id), fact: memoryTextSchema.parse(row.fact),
      embedding: decodeVector(row.embedding), createdAt: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).parse(row.created_at),
    }));
  }
  private async vector(text: string, options: MemoryOptions): Promise<Float32Array> {
    this.read(() => undefined); options.signal?.throwIfAborted();
    try {
      const vector = await waitFor(this.embedder.embed(text, options), options.signal);
      options.signal?.throwIfAborted();
      validVector(vector);
      return new Float32Array(vector);
    } catch (error) {
      if (options.signal?.aborted) throw options.signal.reason;
      if (error instanceof ValidationError || error instanceof EmbeddingUnavailableError) throw error;
      throw new EmbeddingUnavailableError(error);
    }
  }
  async remember(userId: string, fact: string, options: MemoryOptions = {}): Promise<RememberResult> {
    const user = validate(userIdSchema, userId), text = validate(memoryTextSchema, fact);
    options.signal?.throwIfAborted();
    const vector = await this.vector(text, options);
    options.signal?.throwIfAborted();
    return this.read(() => this.transaction(() => {
      const duplicate = this.all(user).map(row => ({ ...row, score: dot(vector, row.embedding) }))
        .filter(row => duplicateScore(row.score)).sort(rank)[0];
      if (duplicate) return { id: duplicate.id, stored: false };
      const id = z.uuid().parse((this.options.id ?? randomUUID)());
      const now = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).parse((this.options.now ?? Date.now)());
      this.#db.prepare("INSERT INTO memories (id,user_id,fact,embedding,created_at) VALUES (?,?,?,?,?)")
        .run(id, user, text, encodeVector(vector), now);
      return { id, stored: true };
    }));
  }
  async recall(userId: string, query: string, options: MemoryOptions = {}): Promise<RecalledMemory[]> {
    const user = validate(userIdSchema, userId), text = validate(memoryTextSchema, query);
    options.signal?.throwIfAborted();
    if (!this.read(() => this.#db.prepare("SELECT id FROM memories WHERE user_id = ? LIMIT 1").get(user))) return [];
    const vector = await this.vector(text, options);
    options.signal?.throwIfAborted();
    return this.read(() => topMemories(this.all(user).map(row => ({ ...row, score: dot(vector, row.embedding) }))));
  }
  async forget(userId: string, id: string, options: MemoryOptions = {}): Promise<boolean> {
    const user = validate(userIdSchema, userId), key = validate(z.uuid(), id);
    options.signal?.throwIfAborted();
    return this.read(() => this.#db.prepare("DELETE FROM memories WHERE id = ? AND user_id = ?").run(key, user).changes > 0);
  }
  list(userId: string): StoredMemory[] {
    const user = validate(userIdSchema, userId);
    return this.read(() => this.all(user).map(({ id, fact, createdAt }) => ({ id, fact, createdAt }))
      .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id)));
  }
  async consolidate(userId: string, sourceIds: string[], summary: string, options: MemoryOptions = {}): Promise<RememberResult> {
    const user = validate(userIdSchema, userId), text = validate(memoryTextSchema, summary);
    const keys = z.array(z.uuid()).min(2).max(10).parse([...new Set(sourceIds)]);
    const vector = await this.vector(text, options);
    options.signal?.throwIfAborted();
    return this.read(() => this.transaction(() => {
      const rows = this.all(user);
      const owned = new Set(rows.map(row => row.id));
      if (!keys.every(key => owned.has(key))) throw new Error("Memórias de origem inválidas.");
      const duplicate = rows.filter(row => !keys.includes(row.id)).map(row => ({ ...row, score: dot(vector, row.embedding) }))
        .filter(row => duplicateScore(row.score)).sort(rank)[0];
      const placeholders = keys.map(() => "?").join(",");
      this.#db.prepare(`DELETE FROM memories WHERE user_id = ? AND id IN (${placeholders})`).run(user, ...keys);
      if (duplicate) return { id: duplicate.id, stored: false };
      const id = z.uuid().parse((this.options.id ?? randomUUID)());
      const now = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).parse((this.options.now ?? Date.now)());
      this.#db.prepare("INSERT INTO memories (id,user_id,fact,embedding,created_at) VALUES (?,?,?,?,?)")
        .run(id, user, text, encodeVector(vector), now);
      return { id, stored: true };
    }));
  }
  close(): void { if (this.#closed) return; this.read(() => { if (this.#owned) this.#db.close(); }); this.#closed = true; }
}
