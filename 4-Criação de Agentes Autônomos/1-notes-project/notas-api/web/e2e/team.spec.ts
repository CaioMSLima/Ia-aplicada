import { test, expect } from "@playwright/test";
test("Ver raciocínio mostra Handoff inline e persistido v3 com ocultação", async ({ page }) => {
  const requestId = "11111111-1111-4111-8111-111111111111", conversationId = "33333333-3333-4333-8333-333333333333";
  let chats = 0;
  await page.route("**/team-fixture/**", async route => {
    if (route.request().url().endsWith("/chat")) {
      chats++;
      await route.fulfill({ json: { answer: "Diagnóstico " + chats, action: null, data: null, mode: "llm", conversationId, requestId,
        metrics: { route: "team" }, ...(chats === 1 ? { trace: [{ type: "handoff", node: "supervisor", from: "supervisor", to: "analista", brief: "Consultar evidências." }] } : {}) } });
    } else await route.fulfill({ json: { request: { requestId, schemaVersion: 3 }, trace: [{
      type: "handoff", node: "supervisor", seq: 1, occurredAt: "2026-11-08T12:00:00.000Z", redacted: true, redactionReason: "policy",
      payload: { from: "supervisor", to: "planejador", brief: null },
    }] } });
  });
  await page.goto("./");
  await page.getByRole("button", { name: "Configurações", exact: true }).click();
  await page.getByLabel("URL da API").fill("http://127.0.0.1:4173/team-fixture/");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  const composer = page.getByRole("textbox", { name: "Mensagem para o OpsPilot" });
  await composer.fill("Analise os fatos"); await page.getByRole("button", { name: "Enviar mensagem" }).click();
  await expect(page.getByText("Diagnóstico 1", { exact: true })).toBeVisible();
  await page.getByText("Ver raciocínio", { exact: false }).first().click();
  await expect(page.getByText("Handoff", { exact: true })).toBeVisible();
  await expect(page.getByText("Consultar evidências.", { exact: true })).toBeVisible();
  await expect(page.getByText("Destino", { exact: true })).toBeVisible();
  await composer.fill("Prepare o plano"); await page.getByRole("button", { name: "Enviar mensagem" }).click();
  await expect(page.getByText("Diagnóstico 2", { exact: true })).toBeVisible();
  await page.getByText("Ver raciocínio", { exact: false }).nth(1).click();
  await expect(page.getByText("Conteúdo ocultado pela API", { exact: false })).toBeVisible();
  await expect(page.getByText("planejador", { exact: true })).toBeVisible();
});
