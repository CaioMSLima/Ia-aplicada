import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, rmdirSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { approvedBase, normalizeBase, validateDist, eligibleRevision, checkRevision } from "./pages.mjs";

test("Pages base must match an explicitly approved path", () => {
  assert.equal(normalizeBase(""), "/");
  assert.equal(normalizeBase("/notas-api"), "/notas-api/");
  assert.equal(approvedBase("/notas-api", "/notas-api/"), "/notas-api/");
  assert.equal(approvedBase("", "/"), "/");
  for (const invalid of [undefined, "https://host/path/", "repo", "//host/", "/../", "/./", "/a//b/", "/a?b", "/a#b", "/a%2fb/"]) assert.throws(() => normalizeBase(invalid));
  assert.throws(() => approvedBase("/notas-api", ""), /PAGES_BASE_PATH/);
  assert.throws(() => approvedBase("/notas-api", "/opspilot/"), /difere/);
});

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "opspilot-pages-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "assets"));
  writeFileSync(join(root, "assets/app.js"), "console.log('fixture')");
  writeFileSync(join(root, "assets/app.css"), "body{}");
  writeFileSync(join(root, "index.html"), '<script type="module" src="/notas-api/assets/app.js"></script><link rel="stylesheet" href="/notas-api/assets/app.css">');
  return root;
}

test("artifact validates its public base and existing JS/CSS", t => {
  const root = fixture(t);
  assert.deepEqual(validateDist(root, "/notas-api/"), { files: 3, assets: 2, base: "/notas-api/" });
  assert.throws(() => validateDist(root, "/opspilot/"), /base/);
  rmSync(join(root, "assets/app.css"));
  assert.throws(() => validateDist(root, "/notas-api/"));
});

test("artifact rejects forbidden names without reading their contents", t => {
  const root = fixture(t);
  for (const name of [".env", "ops.db", "ops.sqlite-wal", "request.log", "server.ts", "app.js.map"]) {
    writeFileSync(join(root, name), "fixture without secrets");
    assert.throws(() => validateDist(root, "/notas-api/"), /publicável/);
    rmSync(join(root, name));
  }
  for (const name of ["node_modules", "src", "data"]) {
    mkdirSync(join(root, name));
    assert.throws(() => validateDist(root, "/notas-api/"), /publicável/);
    rmdirSync(join(root, name));
  }
});

test("artifact rejects symlinks and traversal or external asset URLs", t => {
  const root = fixture(t);
  // Directory junctions work on Windows without developer-mode symlink privileges.
  symlinkSync(join(root, "assets"), join(root, "alias"), process.platform === "win32" ? "junction" : "dir");
  assert.throws(() => validateDist(root, "/notas-api/"), /Symlink/);
  rmSync(join(root, "alias"));
  for (const path of ["/notas-api/../app.js", "/notas-api/%2e%2e/app.js", "https://other.test/app.js"]) {
    writeFileSync(join(root, "index.html"), `<script src="${path}"></script>`);
    assert.throws(() => validateDist(root, "/notas-api/"));
  }
});

const sha = "a".repeat(40), newer = "b".repeat(40);
test("only current main revision can publish, including reruns", () => {
  assert.equal(eligibleRevision("refs/heads/main", sha, sha), true);
  assert.equal(eligibleRevision("refs/heads/main", sha, newer), false);
  assert.equal(eligibleRevision("refs/heads/feature", sha, sha), false);
  assert.throws(() => eligibleRevision("refs/heads/main", sha, "invalid"));
});

test("remote HEAD is checked and failures block publication", async () => {
  const env = { GITHUB_TOKEN: "test-only", GITHUB_REPOSITORY: "owner/repo", GITHUB_REF: "refs/heads/main", GITHUB_SHA: sha };
  let calls = 0;
  const fetcher = async (url, options) => {
    calls++;
    assert.equal(url, "https://api.github.com/repos/owner/repo/commits/main");
    assert.equal(options.headers.Authorization, "Bearer test-only");
    return new Response(JSON.stringify({ sha }), { status: 200 });
  };
  assert.equal(await checkRevision(env, fetcher), true);
  assert.equal(calls, 1);
  assert.equal(await checkRevision({ ...env, GITHUB_REF: "refs/heads/feature" }, fetcher), false);
  assert.equal(calls, 1);
  assert.equal(await checkRevision(env, async () => new Response(JSON.stringify({ sha: newer }))), false);
  await assert.rejects(checkRevision(env, async () => new Response("denied", { status: 403 })), /bloqueada/);
  await assert.rejects(checkRevision(env, async () => { throw Error("network"); }));
  await assert.rejects(checkRevision(env, async () => new Response("not json")));
  await assert.rejects(checkRevision({ ...env, GITHUB_TOKEN: "" }, fetcher));
});
