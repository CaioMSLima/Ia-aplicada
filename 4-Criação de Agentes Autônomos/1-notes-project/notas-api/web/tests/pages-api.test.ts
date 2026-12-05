import test from "node:test";
import assert from "node:assert/strict";
import { pagesApiError } from "../src/pages-api";

test("Pages requires a valid external HTTPS API before sending", () => {
  const origin = "https://opspilot-test.github.io";
  assert.match(pagesApiError(origin, origin + "/")!, /apenas a interface/);
  assert.match(pagesApiError(origin, origin + "/gateway/")!, /apenas a interface/);
  assert.match(pagesApiError(origin, "http://127.0.0.1:3000/")!, /HTTPS/);
  assert.match(pagesApiError(origin, "javascript:alert(1)")!, /válida/);
  assert.match(pagesApiError(origin, "https://user:secret@api.example.test/")!, /válida/);
  assert.equal(pagesApiError(origin, "https://api.example.test/gateway/"), undefined);
});

test("Pages detection respects hostname boundaries and preserves local HTTP", () => {
  for (const origin of ["http://127.0.0.1:5173", "http://localhost:5173", "https://github.io.example.test", "https://fakegithub.io"]) {
    assert.equal(pagesApiError(origin, "http://127.0.0.1:3000/"), undefined);
  }
  assert.match(pagesApiError("https://github.io", "http://api.example.test/")!, /HTTPS/);
});
