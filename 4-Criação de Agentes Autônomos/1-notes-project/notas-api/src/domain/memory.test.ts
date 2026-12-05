import test from "node:test";
import assert from "node:assert/strict";
import { duplicateScore, relevantScore, topMemories, validVector, dot } from "./memory.js";
import { unitVector } from "../memory/testing.js";
import { encodeVector, decodeVector } from "../memory/vector-codec.js";
test("limiares exatos, ranking e corte após filtro", () => {
  assert.equal(duplicateScore(0.92), false); assert.equal(duplicateScore(0.9201), true);
  assert.equal(relevantScore(0.3), true); assert.equal(relevantScore(0.2999), false);
  const rows = [0.1, 0.3, 0.8, 0.9, 0.7].map((score, i) => ({ id: String(i), fact: String(i), score, createdAt: 0 }));
  assert.deepEqual(topMemories(rows).map(r => r.score), [0.9, 0.8, 0.7]);
  assert.deepEqual(topMemories([{ id: "b", fact: "", score: 0.3, createdAt: 1 }, { id: "a", fact: "", score: 0.3, createdAt: 1 }]).map(r => r.id), ["a", "b"]);
  assert.equal(dot(unitVector(), unitVector()), 1);
});
test("codec Float32LE, Buffer desalinhado e corrupção", () => {
  const vector = unitVector(), encoded = encodeVector(vector);
  assert.equal(encoded.length, 1536); assert.equal(encoded.readFloatLE(0), 1);
  const unaligned = Buffer.alloc(1537); encoded.copy(unaligned, 1);
  assert.deepEqual(decodeVector(unaligned.subarray(1)), vector);
  for (const v of [new Float32Array(1), new Float32Array(384), Float32Array.from({ length: 384 }, () => NaN)]) assert.throws(() => validVector(v));
  for (const blob of [Buffer.alloc(4), "bad", Buffer.alloc(1536)]) assert.throws(() => decodeVector(blob));
});
