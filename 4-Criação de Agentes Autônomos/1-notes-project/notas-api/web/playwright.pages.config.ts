import { defineConfig } from "@playwright/test";

const base = process.env.PAGES_BASE_PATH ?? "/notas-api/";
if (!/^\/(?:[a-zA-Z0-9_.-]+\/)*$/.test(base) || base.split("/").some(part => part === "." || part === "..")) throw new Error("PAGES_BASE_PATH de teste inválida.");
export default defineConfig({
  testDir: "./pages-e2e", workers: 1, timeout: 30_000,
  use: { baseURL: "http://127.0.0.1:4180" + base, headless: true },
  webServer: { command: `npm run preview -- --base=${base} --port 4180`, url: "http://127.0.0.1:4180" + base, reuseExistingServer: false, timeout: 60_000 },
  reporter: "list",
});
