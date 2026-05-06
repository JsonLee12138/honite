import { Hono } from 'hono'
import { logger } from 'hono/logger'
import { createFsRouter } from './router'
import { createModuleLoader } from './router/loader'
import { viteMiddleware } from './vite/middleware'
import { createSsrHandler } from './ssr'
import type { ViteDevServer } from 'vite'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

export interface ServerOptions {
  apiDir: string
  apiPrefix?: string
  ssr?: {
    entry: string
    template: string
  }
}

export async function createServer(options: ServerOptions) {
  const { apiDir, apiPrefix = '/api', ssr } = options
  const app = new Hono()

  app.use('*', logger())

  const isDev = process.env.NODE_ENV !== 'production'
  let vite: ViteDevServer | undefined

  if (isDev) {
    const { createServer: createVite } = await import('vite')
    vite = await createVite({
      server: { middlewareMode: true },
      appType: 'custom',
    })
    app.use('*', viteMiddleware(vite))
  }

  const loader = createModuleLoader(vite)
  const middlewareExists = async (path: string) => existsSync(path)

  const apiRouter = await createFsRouter({
    apiDir,
    apiPrefix: '/src/api',
    loader,
    middlewareExists,
  })

  app.route(apiPrefix, apiRouter)

  if (ssr) {
    app.get('*', createSsrHandler({
      ...ssr,
      vite,
    }))
  }

  app.notFound((c) => c.json({ error: 'Not Found' }, 404))

  app.onError((err, c) => {
    console.error('[server]', err)
    return c.json({ error: 'Internal Server Error' }, 500)
  })

  return app
}
