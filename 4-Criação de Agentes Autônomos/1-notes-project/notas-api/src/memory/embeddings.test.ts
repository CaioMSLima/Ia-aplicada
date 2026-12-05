import test from "node:test";
import assert from "node:assert/strict";
import { createEmbedder, type Extractor } from "./embeddings.js";
import { unitVector } from "./testing.js";
import { EmbeddingUnavailableError } from "../domain/memory.js";
import { ValidationError } from "../domain/errors.js";
function extractor(tokens = 5): Extractor {
  return Object.assign(async (_text: string, options: unknown) => {
    assert.deepEqual(options, { pooling: "mean", normalize: true }); return { data: unitVector() };
  }, { tokenizer: (_text: string, options: unknown) => {
    assert.deepEqual(options, { truncation: false, padding: false }); return { input_ids: { dims: [1, tokens] } };
  } });
}
test("lazy, singleton concorrente, retry e cópia independente", async () => {
  let loads = 0;
  const embedder = createEmbedder({ loader: async () => { loads++; if (loads === 1) throw new Error("secret"); return extractor(); } });
  assert.equal(loads, 0);
  await assert.rejects(embedder.embed("first"), EmbeddingUnavailableError);
  const [a,b] = await Promise.all([embedder.embed("second"), embedder.embed("third")]);
  assert.equal(loads, 2); a[0] = 0; assert.equal(b[0], 1);
});
test("tokenização rejeita acima de 512, aceita limite e não carrega para entrada inválida", async () => {
  let loads = 0;
  const embedder = createEmbedder({ loader: async () => { loads++; return extractor(513); } });
  await assert.rejects(embedder.embed(" "), ValidationError); assert.equal(loads, 0);
  await assert.rejects(embedder.embed("valid"), ValidationError);
  await createEmbedder({ loader: async () => extractor(512) }).embed("valid");
});
test("cancelar um consumidor não cancela loader compartilhado; resultado tardio descartado", async () => {
  let complete!: (e: Extractor) => void;
  const embedder = createEmbedder({ loader: () => new Promise(resolve => { complete = resolve; }) });
  const abort = new AbortController();
  const a = embedder.embed("first", { signal: abort.signal });
  const b = embedder.embed("second");
  await Promise.resolve(); await Promise.resolve();
  abort.abort(new Error("cancelled")); await assert.rejects(a, /cancelled/);
  complete(extractor()); assert.deepEqual(await b, unitVector());
});
