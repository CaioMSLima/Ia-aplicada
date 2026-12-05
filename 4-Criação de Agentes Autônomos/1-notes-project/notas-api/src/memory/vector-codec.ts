import { validVector } from "../domain/memory.js";
export function encodeVector(vector: Float32Array): Buffer {
  validVector(vector);
  const buffer = Buffer.alloc(1536);
  vector.forEach((value, index) => buffer.writeFloatLE(value, index * 4));
  return buffer;
}
export function decodeVector(blob: unknown): Float32Array {
  if (!(blob instanceof Uint8Array) || blob.byteLength !== 1536) throw new Error("BLOB inválido.");
  const buffer = Buffer.from(blob.buffer, blob.byteOffset, blob.byteLength);
  const vector = Float32Array.from({ length: 384 }, (_, i) => buffer.readFloatLE(i * 4));
  validVector(vector);
  return vector;
}
