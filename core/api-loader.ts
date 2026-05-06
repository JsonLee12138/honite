import { readdir } from 'node:fs/promises'
import { join, relative, basename } from 'node:path'
import { Hono } from 'hono'
import type { Context, Next } from 'hono'

type RouteHandler = (c: Context) => Response | Promise<Response>
type MiddlewareHandler = (c: Context, next: Next) => Promise<void | Response>

interface RouteModule {
  GET?: RouteHandler
  POST?: RouteHandler
  PUT?: RouteHandler
  DELETE?: RouteHandler
  PATCH?: RouteHandler
  HEAD?: RouteHandler
  OPTIONS?: RouteHandler
  middleware?: MiddlewareHandler
  /** Default export: a Hono sub-app to mount at root level (avoids double /api prefix) */
  default?: Hono
}

export interface LoadApiRoutesResult {
  /** Standard API routes — mount at /api */
  apiApp: Hono
  /** Hono sub-apps — mount at root level (e.g. copilotkit) */
  subApps: Hono[]
}

const HTTP_METHODS = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS'] as const

/**
 * Convert a file-system path to a URL route pattern.
 *
 * Examples:
 *   index.ts        → /
 *   users.ts        → /users
 *   users/index.ts  → /users
 *   [id].ts         → /:id
 *   users/[id].ts   → /users/:id
 */
function filePathToRoute(apiDir: string, filePath: string): string {
  const rel = relative(apiDir, filePath)
    .replace(/\.ts(x)?$/, '')
    .replace(/\\/g, '/')

  // Strip trailing /index
  const withoutIndex = rel.replace(/\/?index$/, '')

  // [param] → :param  (also supports [...slug] catch-all → :slug+)
  const route = withoutIndex.replace(
    /\[\.\.\.(\w+)\]/g,
    ':$1+',
  ).replace(
    /\[(\w+)\]/g,
    ':$1',
  )

  return '/' + (route === '' ? '' : route.replace(/^\//, ''))
}

/**
 * Recursively scan the api directory and return all .ts/.tsx files.
 */
async function scanRouteFiles(dir: string): Promise<string[]> {
  const files: string[] = []
  const entries = await readdir(dir, { withFileTypes: true })

  for (const entry of entries) {
    const fullPath = join(dir, entry.name)
    if (entry.isDirectory()) {
      files.push(...(await scanRouteFiles(fullPath)))
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      files.push(fullPath)
    }
  }

  return files.sort()
}

/**
 * Load all API routes from a directory and register them on a Hono app.
 *
 * Usage in server.ts:
 *   import { loadApiRoutes } from './core/api-loader'
 *   const apiApp = await loadApiRoutes()
 *   app.route('/api', apiApp)
 */
export async function loadApiRoutes(apiDir?: string): Promise<LoadApiRoutesResult> {
  const apiApp = new Hono()
  const subApps: Hono[] = []
  const dir = apiDir ?? join(process.cwd(), 'src', 'api')

  let files: string[]
  try {
    files = await scanRouteFiles(dir)
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      console.warn(`[api-loader] "${dir}" not found, skipping API route registration`)
      return { apiApp, subApps }
    }
    throw err
  }

  for (const filePath of files) {
    const routePath = filePathToRoute(dir, filePath)
    // Dynamic import so Vite/Bun can transform on the fly
    // Add timestamp bust in dev to avoid stale caches
    const importPath = process.env.NODE_ENV === 'production'
      ? filePath
      : `${filePath}?t=${Date.now()}`

    const mod: RouteModule = await import(importPath)
    const relPath = relative(dir, filePath)

    // Default export: Hono sub-app → mount at root level.
    // Hono's route() re-registers sub-app routes with the parent basePath prefix.
    // A sub-app with its own basePath (e.g. /api/copilotkit) would get double-prefixed
    // if mounted under /api, so we return it for root-level mounting instead.
    const defaultExport = mod.default
    if (defaultExport && (defaultExport instanceof Hono || typeof (defaultExport as any).fetch === 'function')) {
      subApps.push(defaultExport)
      console.log(`[api-loader] SUB-APP ${routePath}/*  ← ${relPath} (mounted at root)`)
      continue
    }

    // Register middleware if exported
    if (mod.middleware) {
      apiApp.use(routePath, mod.middleware)
      // Also apply middleware to sub-paths (like Next.js layout)
      if (basename(filePath, '.ts') === 'index' || basename(filePath, '.tsx') === 'index') {
        apiApp.use(`${routePath}/*`, mod.middleware)
      }
    }

    // Register each HTTP method
    for (const method of HTTP_METHODS) {
      const handler = mod[method]
      if (typeof handler === 'function') {
        const lowerMethod = method.toLowerCase() as Lowercase<typeof method>
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          ; (apiApp as any)[lowerMethod](routePath, handler)
        console.log(`[api-loader] ${method.padEnd(7)} /api${routePath}  ← ${relPath}`)
      }
    }
  }

  return { apiApp, subApps }
}
