import test from "node:test";
import assert from "node:assert/strict";
import { withoutSqliteWarning } from "./process-diagnostics.js";

test("diagnósticos retiram somente o aviso SQLite conhecido, preservando erros e outros warnings", () => {
  const warning = "(node:123) ExperimentalWarning: SQLite is an experimental feature and might change at any time\n(Use `node --trace-warnings ...` to show where the warning was created)\n";
  const actual = '{"code":"VALIDATION_ERROR"}\n';
  assert.equal(withoutSqliteWarning(warning + actual), actual);
  const other = "(node:123) ExperimentalWarning: Outro módulo\nError: falha\n    at executor\n";
  assert.equal(withoutSqliteWarning(warning + other), other);
});
