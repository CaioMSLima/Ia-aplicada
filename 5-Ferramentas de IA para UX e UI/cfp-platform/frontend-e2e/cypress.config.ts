import { nxE2EPreset } from '@nx/cypress/plugins/cypress-preset';
import { defineConfig } from 'cypress';
import { setTimeout as delay } from 'node:timers/promises';

const server = 'npx nx run frontend:serve';
const preset = nxE2EPreset(import.meta.url, {
  cypressDir: 'src',
  webServerCommands: { default: server },
  ciWebServerCommand: server,
  webServerConfig: { timeout: 120_000 },
});

export default defineConfig({
  projectId: '64yebj',
  e2e: {
    ...preset,
    baseUrl: 'http://localhost:4200',
    async setupNodeEvents(on, config) {
      const resolved = await preset.setupNodeEvents?.(on, config);
      // Angular can start serving pages while Nest is still compiling.
      if (!config.baseUrl) throw new Error('Defina a baseUrl do frontend no Cypress.');
      const url = new URL('/api/events', config.baseUrl);
      const deadline = Date.now() + 90_000;
      while (Date.now() < deadline) {
        const response = await fetch(url, {
          method: 'HEAD',
          signal: AbortSignal.timeout(3000),
        }).catch(() => undefined);
        if (response?.ok && response.headers.get('content-type')?.includes('application/json')) {
          return resolved;
        }
        await delay(1000);
      }
      throw new Error(`A API de eventos não respondeu em ${url} após 90 segundos.`);
    },
  },
});
