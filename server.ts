import http from 'node:http';
import path from 'node:path';
import { getRequestListener, serve } from '@hono/node-server';
import { createServer } from './core/server';

const isProduction = process.env.NODE_ENV === 'production';

const { app, vite } = await createServer({
  apiDir: path.join(process.cwd(), 'src/api'),
  apiPrefix: '/api',
  isProduction,
  ssr: { entry: '/src/entry-server.tsx', template: './index.html' },
});

const port = Number(process.env.PORT ?? 5173);

if (isProduction) {
  serve({ fetch: app.fetch, port });
}
else {
  const honoListener = getRequestListener(app.fetch);
  const server = http.createServer((req, res) => {
    vite!.middlewares(req, res, () => honoListener(req, res));
  });
  server.listen(port);
}

// eslint-disable-next-line no-console
console.log(`▶ http://localhost:${port}`);
