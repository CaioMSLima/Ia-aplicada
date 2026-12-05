import { defineConfig } from "@playwright/test";
export default defineConfig({
 testDir:"./e2e",fullyParallel:false,workers:1,timeout:45_000,
 use:{baseURL:"http://127.0.0.1:4173/opspilot/",headless:true},
 webServer:[{command:"npm run dev",url:"http://127.0.0.1:5173/opspilot/",reuseExistingServer:false,timeout:60_000},{command:"npm run preview",url:"http://127.0.0.1:4173/opspilot/",reuseExistingServer:false,timeout:60_000},{command:"node --import tsx e2e/api-server.mjs",url:"http://127.0.0.1:4319/status",reuseExistingServer:false,timeout:120_000}],
 reporter:"list",
});
