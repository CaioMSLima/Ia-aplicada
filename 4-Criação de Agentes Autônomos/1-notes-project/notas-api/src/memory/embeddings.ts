import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { ValidationError } from "../domain/errors.js";
import { validate } from "../domain/validate.js";
import { memoryTextSchema, validVector, EmbeddingUnavailableError, type Embedder, type MemoryOptions } from "../domain/memory.js";
export const MODEL = "Xenova/all-MiniLM-L6-v2";
export const REVISION = "751bff37182d3f1213fa05d7196b954e230abad9";
export const FINGERPRINT = JSON.stringify({ model: MODEL, revision: REVISION, package: "4.3.2", device: "cpu", dtype: "fp32", pooling: "mean", normalize: true, dimensions: 384, codec: "Float32LE-v1" });
export interface Extractor {
  (text: string, options: { pooling: "mean"; normalize: true }): Promise<{ data: unknown }>;
  tokenizer(text: string, options: { truncation: false; padding: false }): { input_ids: { dims: readonly number[] } };
}
export interface EmbeddingConfig { cacheDir?: string; offline?: boolean; loader?: () => Promise<Extractor> }
export async function waitFor<T>(operation: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return operation;
  // Attach handlers even if already aborted to consume late rejections.
  return new Promise<T>((resolve, reject) => {
    const abort = () => { cleanup(); reject(signal.reason); };
    const cleanup = () => signal.removeEventListener("abort", abort);
    if (signal.aborted) reject(signal.reason);
    else signal.addEventListener("abort", abort, { once: true });
    operation.then(value => { cleanup(); if (signal.aborted) reject(signal.reason); else resolve(value); },
      error => { cleanup(); reject(signal.aborted ? signal.reason : error); });
  });
}
export function createEmbedder(config: EmbeddingConfig = {}): Embedder {
  let loading: Promise<Extractor> | undefined;
  const cacheDir = resolve(config.cacheDir ?? process.env.MEMORY_MODEL_CACHE ?? fileURLToPath(new URL("../../data/model-cache", import.meta.url)));
  const offline = config.offline ?? process.env.MEMORY_MODEL_OFFLINE === "1";
  const loader = config.loader ?? (async () => {
    const { pipeline } = await import("@huggingface/transformers");
    return await pipeline("feature-extraction", MODEL, { revision: REVISION, device: "cpu", dtype: "fp32",
      cache_dir: cacheDir, local_files_only: offline }) as unknown as Extractor;
  });
  const load = () => {
    if (!loading) loading = Promise.resolve().then(loader).catch(error => { loading = undefined; throw error; });
    return loading;
  };
  return { fingerprint: FINGERPRINT, async embed(text: string, options: MemoryOptions = {}) {
    const parsed = validate(memoryTextSchema, text);
    options.signal?.throwIfAborted();
    try {
      const extractor = await waitFor(load(), options.signal);
      options.signal?.throwIfAborted();
      const tokens = extractor.tokenizer(parsed, { truncation: false, padding: false });
      if (tokens.input_ids.dims.at(-1)! > 512) throw new ValidationError([{ field: "text", message: "Máximo de 512 tokens incluindo especiais." }]);
      const result = await waitFor(extractor(parsed, { pooling: "mean", normalize: true }), options.signal);
      validVector(result.data);
      return new Float32Array(result.data);
    } catch (error) {
      if (options.signal?.aborted) throw options.signal.reason;
      if (error instanceof ValidationError) throw error;
      throw new EmbeddingUnavailableError(error);
    }
  } };
}
let singleton: Embedder | undefined;
export function getEmbedder(): Embedder { return singleton ??= createEmbedder(); }
