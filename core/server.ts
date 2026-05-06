import type { ViteDevServer } from 'vite';
import { existsSync } from 'node:fs';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { logger } from 'hono/logger';
import { createFsRouter } from './router';
import { createModuleLoader } from './router/loader';
import { createSsrHandler } from './ssr';

export interface ServerOptions {
  apiDir: string;
  apiPrefix?: string;
  isProduction?: boolean;
  ssr?: {
    entry: string;
    template: string;
  };
}

export interface ServerArtifacts {
  app: Hono;
  vite?: ViteDevServer;
}

export async function createServer(
  options: ServerOptions,
): Promise<ServerArtifacts> {
  const { apiDir, apiPrefix = '/api', ssr } = options;
  const app = new Hono();

  app.use('*', logger());

  const isProduction
    = options.isProduction ?? process.env.NODE_ENV === 'production';
  let vite: ViteDevServer | undefined;

  if (!isProduction) {
    const { createServer: createVite } = await import('vite');
    vite = await createVite({
      server: { middlewareMode: true },
      appType: 'custom',
    });
  }
  else {
    app.use('*', serveStatic({ root: './dist/client' }));
  }

  const loader = createModuleLoader(vite);
  const middlewareExists = async (path: string) => existsSync(path);

  const apiRouter = await createFsRouter({
    apiDir,
    loader,
    middlewareExists,
  });

  app.route(apiPrefix, apiRouter);

  if (ssr) {
    app.get(
      '*',
      createSsrHandler({
        ...ssr,
        vite,
      }),
    );
  }

  app.notFound(c => c.json({ error: 'Not Found' }, 404));

  app.onError((err, c) => {
    console.error('[server]', err);
    return c.json({ error: 'Internal Server Error' }, 500);
  });

  return { app, vite };
}
