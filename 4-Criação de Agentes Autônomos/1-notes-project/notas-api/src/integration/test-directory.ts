import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import type { TestContext } from "node:test";

export async function testDirectory(t: TestContext): Promise<string> {
  const parent = resolve(tmpdir());
  const directory = await mkdtemp(join(parent, "notas-api-002-"));
  t.after(async () => {
    assert.equal(dirname(resolve(directory)), parent);
    assert.ok(basename(directory).startsWith("notas-api-002-"));
    await rm(directory, { recursive: true, force: true });
  });
  return directory;
}
