import { randomUUID, createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import {
  conversationIdSchema, conversationSchema, storedMessageSchema, historyLimitSchema,
  turnMessagesSchema, ConversationNotFoundError, ConversationStorageError,
  type TurnMessages,
} from "../domain/conversation.js";
import { validate } from "../domain/validate.js";
import type { ConversationStore } from "./conversation-store.js";
import { CONVERSATION_SCHEMA } from "./conversation-schema.js";

import { RECENT_MESSAGES, SUMMARY_BATCH, SNAPSHOT_MAX_CHARS, conversationSummarySchema, summaryTextSchema,
  type SummarySnapshot, type ConversationSummary } from "../domain/conversation-summary.js";

const namespaces = new WeakMap<DatabaseSync, object>();
function fingerprint(rows: readonly unknown[]): string { return createHash("sha256").update(JSON.stringify(rows)).digest("hex"); }
interface StoreOptions { now?: () => string; id?: () => string }

export class SqliteConversationStore implements ConversationStore {
  readonly #db: DatabaseSync;
  readonly summaryNamespace: object | string;
  readonly #owned: boolean;
  #closed = false;
  readonly #now: () => string;
  readonly #id: () => string;

  constructor(source: string | DatabaseSync = process.env.OPSPILOT_DB ?? "./data/opspilot.db", options: StoreOptions = {}) {
    this.#owned = typeof source === "string";
    this.#now = options.now ?? (() => new Date().toISOString());
    this.#id = options.id ?? randomUUID;
    if (typeof source === "string") validate(z.string().refine(s => s.trim().length > 0 && !s.includes("\0")), source);
    try {
      if (typeof source === "string") {
        if (source !== ":memory:") mkdirSync(dirname(source), { recursive: true });
        this.#db = new DatabaseSync(source);
      } else this.#db = source;
    } catch (error) { throw new ConversationStorageError(error); }
    if (typeof source === "string" && source !== ":memory:") this.summaryNamespace = resolve(source).toLowerCase();
    else {
      let key = namespaces.get(this.#db);
      if (!key) { key = {}; namespaces.set(this.#db, key); }
      this.summaryNamespace = key;
    }
    try {
      this.#db.prepare("PRAGMA foreign_keys = ON").run();
      this.#db.exec("PRAGMA busy_timeout = 1000");
      this.transaction(() => {
        for (const statement of CONVERSATION_SCHEMA) this.#db.prepare(statement).run();
      });
    } catch (error) {
      if (this.#owned) this.#db.close();
      throw new ConversationStorageError(error);
    }
  }

  private read<T>(operation: () => T): T {
    try {
      if (this.#closed) throw new Error("Store fechada.");
      return operation();
    } catch (error) {
      if (error instanceof ConversationNotFoundError || error instanceof ConversationStorageError) throw error;
      throw new ConversationStorageError(error);
    }
  }

  private transaction<T>(operation: () => T, mode = 'IMMEDIATE'): T {
    this.#db.exec(mode === "DEFERRED" ? "BEGIN DEFERRED" : "BEGIN IMMEDIATE");
    try {
      const result = operation();
      this.#db.prepare("COMMIT").run();
      return result;
    } catch (error) {
      try { this.#db.prepare("ROLLBACK").run(); }
      catch (rollbackError) { throw new AggregateError([error, rollbackError], "Falha ao reverter transação."); }
      throw error;
    }
  }

  private requireConversation(id: string): void {
    if (!this.#db.prepare("SELECT id FROM conversations WHERE id = ?").get(id)) throw new ConversationNotFoundError();
  }

  create() {
    return this.read(() => {
      const conversation = conversationSchema.parse({ id: this.#id(), createdAt: this.#now() });
      this.#db.prepare("INSERT INTO conversations (id, created_at) VALUES (?, ?)").run(conversation.id, conversation.createdAt);
      return conversation;
    });
  }

  lastMessages(conversationId: string, limit: number) {
    const id = validate(conversationIdSchema, conversationId);
    const count = validate(historyLimitSchema, limit);
    return this.read(() => {
      this.requireConversation(id);
      return this.#db.prepare(`SELECT seq, id, conversation_id AS conversationId, role, content, created_at AS createdAt
        FROM messages WHERE conversation_id = ? ORDER BY seq DESC LIMIT ?`).all(id, count)
        .reverse().map(row => storedMessageSchema.parse(row));
    });
  }

  append(conversationId: string, messages: TurnMessages): void {
    const id = validate(conversationIdSchema, conversationId);
    const pair = validate(turnMessagesSchema, messages);
    this.read(() => {
      this.transaction(() => {
        this.requireConversation(id);
        const insert = this.#db.prepare("INSERT INTO messages (id, conversation_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)");
        for (const message of pair) {
          const row = storedMessageSchema.omit({ seq: true }).parse({
            ...message, id: this.#id(), conversationId: id, createdAt: this.#now(),
          });
          insert.run(row.id, row.conversationId, row.role, row.content, row.createdAt);
        }
      });
    });
  }


  private summaryRow(id: string): ConversationSummary | null {
    const row = this.#db.prepare("SELECT conversation_id AS conversationId, summary, through_seq AS throughSeq, revision, updated_at AS updatedAt FROM conversation_summaries WHERE conversation_id = ?").get(id);
    if (!row) return null;
    const parsed = conversationSummarySchema.parse(row);
    const covered = this.#db.prepare("SELECT conversation_id FROM messages WHERE seq = ?").get(parsed.throughSeq);
    const after = this.#db.prepare("SELECT count(*) n FROM messages WHERE conversation_id = ? AND seq > ?").get(id, parsed.throughSeq)!.n;
    if (covered?.conversation_id !== id || Number(after) < RECENT_MESSAGES) throw new Error("Cobertura de resumo inválida.");
    return parsed;
  }
  currentSummary(conversationId: string): ConversationSummary | null {
    const id = validate(conversationIdSchema, conversationId);
    return this.read(() => { this.requireConversation(id); return this.summaryRow(id); });
  }
  summarySnapshot(conversationId: string): SummarySnapshot {
    const id = validate(conversationIdSchema, conversationId);
    return this.read(() => this.transaction(() => {
      this.requireConversation(id);
      const summary = this.summaryRow(id);
      const recent = this.lastMessages(id, RECENT_MESSAGES);
      const start = recent[0]?.seq ?? 0;
      const count = this.#db.prepare("SELECT count(*) n FROM messages WHERE conversation_id = ? AND seq > ? AND seq < ?")
        .get(id, summary?.throughSeq ?? 0, start)!.n;
      const eligibleCount = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).parse(count);
      const eligible: ReturnType<typeof this.lastMessages> = [];
      let size = 0, complete = true;
      const statement = this.#db.prepare(`SELECT seq, id, conversation_id AS conversationId, role, content, created_at AS createdAt
        FROM messages WHERE conversation_id = ? AND seq > ? AND seq < ? ORDER BY seq`);
      for (const row of statement.iterate(id, summary?.throughSeq ?? 0, start)) {
        const parsed = storedMessageSchema.parse(row);
        size += JSON.stringify(parsed).length;
        if (size > SNAPSHOT_MAX_CHARS) { complete = false; break; }
        eligible.push(parsed);
      }
      return { conversationId: id, summary, recent, eligible, eligibleCount, complete, fingerprint: fingerprint(eligible) };
    }, "DEFERRED"));
  }
  commitSummary(snapshot: SummarySnapshot, text: string, options: { signal?: AbortSignal; canCommit?: () => boolean } = {}) {
    const id = validate(conversationIdSchema, snapshot.conversationId);
    const summary = validate(summaryTextSchema, text);
    options.signal?.throwIfAborted();
    return this.read(() => this.transaction(() => {
      this.requireConversation(id);
      const current = this.summaryRow(id);
      const conflict = () => ({ committed: false, current });
      if (!snapshot.complete || snapshot.eligibleCount !== snapshot.eligible.length || snapshot.eligible.length < SUMMARY_BATCH ||
        (current?.revision ?? 0) !== (snapshot.summary?.revision ?? 0) ||
        (current?.throughSeq ?? 0) !== (snapshot.summary?.throughSeq ?? 0)) return conflict();
      const throughSeq = snapshot.eligible.at(-1)!.seq;
      const start = snapshot.recent[0]?.seq;
      const high = snapshot.recent.at(-1)?.seq;
      if (!start || !high || snapshot.recent.length !== RECENT_MESSAGES || throughSeq >= start || throughSeq <= (current?.throughSeq ?? 0)) return conflict();
      const rows = this.#db.prepare(`SELECT seq, id, conversation_id AS conversationId, role, content, created_at AS createdAt
        FROM messages WHERE conversation_id = ? AND seq > ? AND seq < ? ORDER BY seq`)
        .all(id, current?.throughSeq ?? 0, start).map(row => storedMessageSchema.parse(row));
      const capturedRecent = this.#db.prepare(`SELECT seq, id, conversation_id AS conversationId, role, content, created_at AS createdAt
        FROM messages WHERE conversation_id = ? AND seq <= ? ORDER BY seq DESC LIMIT ?`)
        .all(id, high, RECENT_MESSAGES).reverse().map(row => storedMessageSchema.parse(row));
      if (fingerprint(rows) !== snapshot.fingerprint || fingerprint(snapshot.eligible) !== snapshot.fingerprint ||
          fingerprint(capturedRecent) !== fingerprint(snapshot.recent)) return conflict();
      options.signal?.throwIfAborted();
      if (options.canCommit && !options.canCommit()) return conflict();
      const next = conversationSummarySchema.parse({ conversationId: id, summary, throughSeq,
        revision: (current?.revision ?? 0) + 1, updatedAt: this.#now() });
      this.#db.prepare(`INSERT INTO conversation_summaries (conversation_id,summary,through_seq,revision,updated_at) VALUES (?,?,?,?,?)
        ON CONFLICT(conversation_id) DO UPDATE SET summary=excluded.summary,through_seq=excluded.through_seq,
        revision=excluded.revision,updated_at=excluded.updated_at`).run(id,summary,throughSeq,next.revision,next.updatedAt);
      return { committed: true, current: next };
    }));
  }

  close(): void {
    if (this.#closed) return;
    this.read(() => { if (this.#owned) this.#db.close(); });
    this.#closed = true;
  }
}
