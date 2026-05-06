import { join } from 'node:path'
import { Hono } from 'hono'
import { scanApiFiles } from './scan'
import { toRoutePattern } from './path'
import { collectCascade } from './middleware'
import type { RouteModule, Handler, Middleware, HTTP_METHODS } from './types'

const METHODS: HTTP_METHODS[] = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS', 'HEAD']

export interface FsRouterOptions {
  apiDir: string
  apiPrefix: string
  loader: (absPath: string) => Promise<RouteModule>
  middlewareExists: (path: string) => Promise<boolean>
}

/**
 * Convert a glob key returned by scanApiFiles to an absolute path.
 * Glob keys look like `/src/api/hello.ts`; absolute paths are joined with cwd.
 */
function toAbsPath(globKey: string): string {
  return join(process.cwd(), globKey.startsWith('/') ? globKey.slice(1) : globKey)
}

export async function createFsRouter(options: FsRouterOptions): Promise<Hono> {
  const { apiDir, apiPrefix, loader, middlewareExists } = options
  const app = new Hono()

  const files = await scanApiFiles(apiDir, apiPrefix)

  for (const file of files) {
    const absPath = toAbsPath(file)
    const mod = await loader(absPath)
    const pattern = toRoutePattern(absPath, apiDir)

    if (pattern === null) continue

    if (mod.default instanceof Hono) {
      app.route(pattern, mod.default)
      continue
    }

    const cascade = await collectCascade(
      absPath, apiDir,
      loader,
      middlewareExists
    )

    for (const method of METHODS) {
      const exp = mod[method]
      if (!exp) continue

      const handlers: (Handler | Middleware)[] = Array.isArray(exp) ? exp : [exp]
      const routeFn = (app as any)[method.toLowerCase()]
      if (typeof routeFn === 'function') {
        routeFn.call(app, pattern, ...cascade, ...handlers)
      }
    }
  }

  return app
}
