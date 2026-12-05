import { test, expect } from "@playwright/test";

const base = process.env.PAGES_BASE_PATH ?? "/notas-api/";
test("Pages build loads and reloads with no failed assets", async ({ page }) => {
  const failures: string[] = [];
  page.on("pageerror", error => failures.push(error.message));
  page.on("response", response => { if (response.status() >= 400) failures.push(response.url()); });
  await page.goto("./");
  await expect(page.getByRole("heading", { name: "War Room", exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "O que vamos investigar?" })).toBeVisible();
  await page.getByRole("button", { name: "Configurações", exact: true }).click();
  await expect(page.getByLabel("URL da API")).toBeVisible();
  expect(failures).toEqual([]);
});

test("Pages host blocks unconfigured/HTTP API before fetch and allows HTTPS approval flow", async ({ page }) => {
  const origin = "https://opspilot-test.github.io";
  const requestId = "11111111-1111-4111-8111-111111111111", conversationId = "33333333-3333-4333-8333-333333333333";
  let staticPosts = 0, apiPosts = 0;
  const failures: string[] = [];
  page.on("pageerror", error => failures.push(error.message));
  await page.route(origin + "/**", async route => {
    if (route.request().method() !== "GET") { staticPosts++; await route.abort(); return; }
    const url = new URL(route.request().url());
    const response = await route.fetch({ url: "http://127.0.0.1:4180" + url.pathname });
    await route.fulfill({ response });
  });
  const createdAt = new Date().toISOString();
  const approval = {
    id: "22222222-2222-4222-8222-222222222222", sourceRequestId: requestId, conversationId,
    state: "pending", tool: "open_incident", summary: "Abrir incidente medium", target: "checkout",
    consequences: "Cria um incidente após aprovação.", createdAt, expiresAt: new Date(Date.now() + 900_000).toISOString(),
    decision: null, execution: { status: "not_started", result: null, errorCode: null },
  };
  await page.route("https://api.example.test/**", async route => {
    apiPosts++;
    if (route.request().url().endsWith("/chat")) await route.fulfill({ status: 202, json: {
      answer: "Aguardando sua decisão.", action: null, data: null, mode: "local", requestId, conversationId, metrics: {},
      approval, approvalToken: "A".repeat(43), trace: [{ type: "action", node: "react", callId: "smoke", tool: "open_incident" }],
    } });
    else {
      const { decision } = route.request().postDataJSON();
      await route.fulfill({ json: { approval: { ...approval, state: decision === "approve" ? "approved" : "denied", decision, decidedAt: new Date().toISOString(),
        ...(decision === "approve" ? { execution: { status: "succeeded", errorCode: null, result: {
          id: "44444444-4444-4444-8444-444444444444", title: "Pagamento", service_id: "checkout", severity: "medium", status: "open", created_at: createdAt, resolved_at: null, summary: null,
        } } } : {}),
      } } });
    }
  });
  await page.goto(origin + base);
  const composer = page.getByRole("textbox", { name: "Mensagem para o OpsPilot" });
  await composer.fill("abra um incidente medium do checkout");
  await page.getByRole("button", { name: "Enviar mensagem" }).click();
  await expect(page.getByText("O GitHub Pages hospeda apenas a interface.", { exact: false })).toBeVisible();
  expect(staticPosts).toBe(0);
  await page.getByRole("button", { name: "Configurações", exact: true }).click();
  await page.getByLabel("URL da API").fill("http://127.0.0.1:3000/");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await composer.fill("liste serviços");
  await page.getByRole("button", { name: "Enviar mensagem" }).click();
  await expect(page.getByText("Configure uma API HTTPS", { exact: false })).toBeVisible();
  expect(staticPosts).toBe(0);
  await page.getByRole("button", { name: "Configurações", exact: true }).click();
  await page.getByLabel("URL da API").fill("https://api.example.test/");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await composer.fill("abra um incidente medium do checkout");
  await page.getByRole("button", { name: "Enviar mensagem" }).click();
  await expect(page.getByRole("button", { name: "Aprovar", exact: true })).toBeVisible();
  await page.locator("summary").filter({ hasText: "Ver raciocínio" }).click();
  await expect(page.getByText("Ação solicitada", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Negar", exact: true }).click();
  await expect(page.getByText("Ação não executada.", { exact: true })).toBeVisible();
  await composer.fill("abra um incidente medium do checkout");
  await page.getByRole("button", { name: "Enviar mensagem" }).click();
  await page.getByRole("button", { name: "Aprovar", exact: true }).click();
  await expect(page.getByText("Ação executada e registrada.", { exact: true })).toBeVisible();
  expect(apiPosts).toBe(4);
  expect(failures).toEqual([]);
});
