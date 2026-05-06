import type { Handler, HTTP_METHODS, Middleware, RouteModule } from './types';
import { Hono } from 'hono';
import { collectCascade } from './middleware';
import { toRoutePattern } from './path';
import { scanApiFiles } from './scan';

const METHODS: HTTP_METHODS[] = [
  'GET',
  'POST',
  'PUT',
  'DELETE',
  'PATCH',
  'OPTIONS',
  'HEAD',
];

export interface FsRouterOptions {
  apiDir: string;
  loader: (absPath: string) => Promise<RouteModule>;
  middlewareExists: (path: string) => Promise<boolean>;
}

export async function createFsRouter(options: FsRouterOptions): Promise<Hono> {
  const { apiDir, loader, middlewareExists } = options;
  const app = new Hono();

  const files = await scanApiFiles(apiDir);

  for (const absPath of files) {
    const mod = await loader(absPath);
    const pattern = toRoutePattern(absPath, apiDir);
    if (pattern === null)
      continue;

    if (
      mod.default
      && typeof (mod.default as any).fetch === 'function'
      && typeof (mod.default as any).route === 'function'
    ) {
      app.route(pattern, mod.default as Hono);
      continue;
    }

    const cascade = await collectCascade(
      absPath,
      apiDir,
      loader,
      middlewareExists,
    );

    for (const method of METHODS) {
      const exp = mod[method];
      if (!exp)
        continue;

      const handlers: (Handler | Middleware)[] = Array.isArray(exp)
        ? exp
        : [exp];
      const routeFn = (app as any)[method.toLowerCase()];
      if (typeof routeFn === 'function') {
        routeFn.call(app, pattern, ...cascade, ...handlers);
      }
    }
  }

  return app;
}
