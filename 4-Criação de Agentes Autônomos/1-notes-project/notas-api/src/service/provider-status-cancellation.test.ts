import test from "node:test";
import assert from "node:assert/strict";
import { ProviderStatusService } from "./provider-status-service.js";

test("status propaga abort do turno e não faz retries durante fetch/corpo", async () => {
  for (const body of [false, true]) {
    const controller = new AbortController();
    let calls = 0;
    const service = new ProviderStatusService(async (_url, init) => {
      calls++;
      assert.ok(init.signal);
      if (!body) { controller.abort(); throw new Error("cancel"); }
      return Object.assign(new Response(), { json: async () => { controller.abort(); throw new Error("cancel"); } });
    });
    const result = await service.check({}, controller.signal);
    assert.match(result, /cancelada/);
    assert.equal(calls, 1);
  }
});
