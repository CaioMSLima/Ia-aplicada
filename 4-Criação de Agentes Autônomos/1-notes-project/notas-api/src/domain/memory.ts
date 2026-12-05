import { z } from "zod";
export const MEMORY_DIMENSIONS = 384;
export const userIdSchema = z.string().trim().min(1).max(128).refine(s => !s.includes("\0"));
export const memoryTextSchema = z.string().trim().min(1).max(2000).refine(s => !s.includes("\0"));
export interface MemoryOptions { signal?: AbortSignal }
export interface Embedder { readonly fingerprint: string; embed(text: string, options?: MemoryOptions): Promise<Float32Array> }
export interface RecalledMemory { id: string; fact: string; score: number }
export interface RememberResult { id: string; stored: boolean }
export class EmbeddingUnavailableError extends Error {
  readonly code = "EMBEDDING_UNAVAILABLE";
  constructor(cause?: unknown) { super("Não foi possível calcular o embedding local.", { cause }); }
}
export class MemoryStorageError extends Error {
  readonly code = "MEMORY_STORAGE_ERROR";
  constructor(cause?: unknown) { super("Não foi possível acessar as memórias.", { cause }); }
}
export function validVector(v: unknown): asserts v is Float32Array {
  if (!(v instanceof Float32Array) || v.length !== MEMORY_DIMENSIONS) throw new Error("Dimensão inválida.");
  let n = 0;
  for (const x of v) { if (!Number.isFinite(x)) throw new Error("Vetor inválido."); n += x * x; }
  if (Math.abs(Math.sqrt(n) - 1) > 1e-4) throw new Error("Norma inválida.");
}
export function dot(a: Float32Array, b: Float32Array): number {
  let score = 0;
  for (let i = 0; i < MEMORY_DIMENSIONS; i++) score += a[i] * b[i];
  return score;
}
export const duplicateScore = (score: number) => score > 0.92;
export const relevantScore = (score: number) => score >= 0.3;
export interface RankedMemory extends RecalledMemory { createdAt: number }
export function rank(a: RankedMemory, b: RankedMemory): number {
  return b.score - a.score || a.createdAt - b.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}
export function topMemories(rows: RankedMemory[]): RecalledMemory[] {
  return rows.filter(row => relevantScore(row.score)).sort(rank).slice(0, 3).map(({ id, fact, score }) => ({ id, fact, score }));
}
