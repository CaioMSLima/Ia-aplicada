import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const serverDistFolder = dirname(fileURLToPath(import.meta.url));
const browserDistFolder = resolve(serverDistFolder, '../browser');

const app = express();
app.use(express.json());

if (existsSync('.env')) loadEnvFile();
if (isMainModule(import.meta.url)) {
  process.env['NG_ALLOWED_HOSTS'] ??= 'localhost';
}
const angularApp = new AngularNodeAppEngine();

app.post('/api/brag', async (req, res) => {
  const definition = req.body?.definition;
  if (
    typeof definition !== 'string' ||
    !definition.trim() ||
    definition.length > 1000
  ) {
    res
      .status(400)
      .json({ error: 'Informe uma conquista de até 1000 caracteres.' });
    return;
  }
  try {
    const { bragGeneratorFlow } = await import('./flows');
    const result = await bragGeneratorFlow({ definition: req.body.definition });
    res.json(result);
  } catch (error) {
    console.error(
      'Falha no bragGeneratorFlow',
      error instanceof Error ? error.name : 'Erro',
    );
    res.status(500).json({ error: 'Não foi possível gerar a conquista.' });
  }
});

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use('/**', (req, res, next) => {
  angularApp
    .handle(req)
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next(),
    )
    .catch(next);
});

/**
 * Start the server if this module is the main entry point.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url)) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, () => {
    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);
