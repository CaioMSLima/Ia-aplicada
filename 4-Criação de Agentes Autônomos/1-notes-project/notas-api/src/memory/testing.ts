import type { MemoryStore } from "../memory-store.js";
/** Explicit stateless test double for pre-memory regression scenarios. */
export const emptyMemory: MemoryStore = {
  async recall() { return []; }, async remember() { throw new Error("Not used by this test."); },
  async forget() { return false; }, list() { return []; },
  async consolidate() { throw new Error("Not used by this test."); }, close() {},
};
export function unitVector(axis = 0): Float32Array { const v = new Float32Array(384); v[axis] = 1; return v; }
