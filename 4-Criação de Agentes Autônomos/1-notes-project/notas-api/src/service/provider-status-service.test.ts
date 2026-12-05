import test from "node:test";
import assert from "node:assert/strict";
import { providerStatusInputSchema, providerStatusResponseSchema } from "../domain/provider-status.js";
import { ProviderStatusService, PROVIDER_ENDPOINTS, fetchProviderStatus, type ProviderFetch } from "./provider-status-service.js";

function valid() {
  return Response.json({ page: { id: "ignored" }, status: { indicator: "none", description: "All Systems Operational" } });
}

test("fachada da referência retorna string e orientação legível na falha final", async () => {
  assert.equal(await fetchProviderStatus("github", async () => valid()), "github está none - All Systems Operational");
  let count = 0;
  const result = await fetchProviderStatus("cloudflare", async () => {
    count++;
    throw new TypeError("não expor esta mensagem interna");
  });
  assert.equal(count, 3);
  assert.match(result, /Não consegui consultar o status de cloudflare/);
  assert.match(result, /alertas disponíveis.*plantonista/);
  assert.doesNotMatch(result, /mensagem interna|\n/);
});

test("schemas definem enum/default/descrição e selecionam status sem metadados", () => {
  assert.deepEqual(providerStatusInputSchema.parse({}), { provider: "github" });
  assert.deepEqual(providerStatusInputSchema.parse({ provider: "cloudflare" }), { provider: "cloudflare" });
  assert.ok(providerStatusInputSchema.shape.provider.description?.includes("github"));
  assert.deepEqual(providerStatusResponseSchema.parse({ page: {}, status: { indicator: "none", description: "OK", extra: true } }),
    { status: { indicator: "none", description: "OK" } });
});

test("sucesso usa endpoint fixo, GET, sinal, sem autenticação e uma linha", async () => {
  const calls: string[] = [];
  const service = new ProviderStatusService(async (url, init) => {
    calls.push(url);
    assert.equal(init.method, "GET");
    assert.equal(init.redirect, "manual");
    assert.ok(init.signal instanceof AbortSignal);
    assert.equal(init.signal.aborted, false);
    const headers = new Headers(init.headers);
    assert.equal(headers.has("Authorization"), false);
    assert.equal(headers.get("Accept"), "application/json");
    assert.ok(headers.get("User-Agent"));
    return Response.json({ page: { id: "not-in-context" }, status: { indicator: " minor\n", description: "Partial\r\n system   outage" } });
  });
  assert.equal(await service.check(), "github está minor - Partial system outage");
  assert.equal(await service.check({ provider: "cloudflare" }), "cloudflare está minor - Partial system outage");
  assert.deepEqual(calls, [PROVIDER_ENDPOINTS.github, PROVIDER_ENDPOINTS.cloudflare]);
});

test("entrada inválida é observação, sem fetch e sem rejeição", async () => {
  let count = 0;
  const service = new ProviderStatusService(async () => { count++; return valid(); });
  for (const input of [null, [], 42, { provider: "unknown" }, { provider: 1 }, { provider: "" }, { url: "https://example.com" }]) {
    assert.match(await service.check(input), /entrada inválida/);
  }
  assert.equal(count, 0);
});

for (const failure of ["network", "http"] as const) {
  for (const succeedAt of [2, 3]) {
    test(`${failure}: sucesso na tentativa ${succeedAt} encerra sem chamada adicional`, async () => {
      let count = 0;
      const service = new ProviderStatusService(async () => {
        count++;
        if (count === succeedAt) return valid();
        if (failure === "network") throw new TypeError("segredo de rede");
        return new Response("segredo do provedor", { status: 503 });
      });
      assert.equal(await service.check(), "github está none - All Systems Operational");
      assert.equal(count, succeedAt);
    });
  }
  test(`${failure}: três falhas retornam observação sem quarta tentativa`, async () => {
    let count = 0;
    const service = new ProviderStatusService(async () => {
      count++;
      if (failure === "network") throw new Error("segredo de rede");
      return new Response("<html>segredo</html>", { status: 500 });
    });
    const result = await service.check();
    assert.equal(count, 3);
    assert.match(result, /3 tentativas/);
    assert.match(result, failure === "network" ? /falha de rede/ : /HTTP 500/);
    assert.doesNotMatch(result, /segredo|html|\n/);
  });
}

for (const status of [301, 400, 403, 404, 429]) {
  test(`HTTP ${status} não é repetido nem expõe corpo`, async () => {
    let count = 0;
    const service = new ProviderStatusService(async () => { count++; return new Response("corpo privado", { status }); });
    assert.match(await service.check(), new RegExp(`HTTP ${status}`));
    assert.equal(count, 1);
  });
}

test("JSON/schema inválidos não são repetidos; campos vazios/tipos errados são rejeitados", async () => {
  for (const raw of ["not json", "null", "{}", '{"status":{}}', '{"status":{"indicator":1,"description":"OK"}}',
    '{"status":{"indicator":"none","description":null}}', '{"status":{"indicator":" ","description":"OK"}}',
    '{"status":{"indicator":"none","description":" "}}']) {
    let count = 0;
    const service = new ProviderStatusService(async () => { count++; return new Response(raw); });
    assert.match(await service.check(), /resposta inválida/, raw);
    assert.equal(count, 1, raw);
  }
});

test("falha transitória seguida de erro definitivo encerra antes da terceira chamada", async () => {
  for (const next of [() => new Response("{}"), () => new Response("", { status: 404 })]) {
    let count = 0;
    const service = new ProviderStatusService(async () => { if (++count === 1) throw new TypeError(); return next(); });
    assert.match(await service.check(), /resposta inválida|HTTP 404/);
    assert.equal(count, 2);
  }
});

test("timeout de fetch: 6000 ms por tentativa, três sinais distintos sem espera real", async t => {
  const signals: AbortSignal[] = [];
  t.mock.method(AbortSignal, "timeout", (delay: number) => {
    assert.equal(delay, 6000);
    const signal = AbortSignal.abort(new DOMException("timeout simulado", "TimeoutError"));
    signals.push(signal);
    return signal;
  });
  let count = 0;
  const service = new ProviderStatusService(async (_url, init) => {
    count++;
    assert.ok(init.signal?.aborted);
    throw init.signal.reason;
  });
  const result = await service.check();
  assert.match(result, /timeout; 3 tentativas/);
  assert.equal(count, 3);
  assert.equal(new Set(signals).size, 3);
});

test("timeout na leitura do corpo recebe o mesmo prazo e pode recuperar", async t => {
  const controllers: AbortController[] = [];
  t.mock.method(AbortSignal, "timeout", (delay: number) => {
    assert.equal(delay, 6000);
    const controller = new AbortController();
    controllers.push(controller);
    return controller.signal;
  });
  let count = 0;
  const service = new ProviderStatusService(async (_url, init) => {
    const controller = controllers.at(-1)!;
    assert.equal(controller.signal, init.signal);
    if (++count === 2) return valid();
    return new class extends Response {
      override async json(): Promise<never> {
        controller.abort(new DOMException("leitura expirada", "TimeoutError"));
        throw controller.signal.reason;
      }
    }();
  });
  assert.equal(await service.check(), "github está none - All Systems Operational");
  assert.equal(count, 2);
  assert.notEqual(controllers[0]?.signal, controllers[1]?.signal);
});

test("falha de transporte na leitura pode ser repetida", async () => {
  let count = 0;
  const service = new ProviderStatusService(async () => {
    if (++count > 1) return valid();
    return new class extends Response {
      override async json(): Promise<never> { throw new TypeError("conexão interrompida"); }
    }();
  });
  assert.equal(await service.check(), "github está none - All Systems Operational");
  assert.equal(count, 2);
});

test("falhas inesperadas ou de limpeza não rejeitam nem expõem mensagens internas", async () => {
  const broken: ProviderFetch = async () => null as unknown as Response;
  assert.match(await new ProviderStatusService(broken).check(), /erro inesperado/);
  const input = new Proxy({}, { get() { throw new Error("segredo"); } });
  assert.doesNotMatch(await new ProviderStatusService(broken).check(input), /segredo/);
  let count = 0;
  const service = new ProviderStatusService(async () => {
    if (++count > 1) return valid();
    return new Response(new ReadableStream({ cancel() { return Promise.reject(new Error("segredo")); } }), { status: 503 });
  });
  assert.equal(await service.check(), "github está none - All Systems Operational");
  assert.equal(count, 2);
});
