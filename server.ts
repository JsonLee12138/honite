import fs from 'node:fs/promises'
import http from 'node:http'
import { Transform } from 'node:stream'
import { Hono } from 'hono'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import type { ViteDevServer } from 'vite'
import { loadApiRoutes } from './core/api-loader'

// Constants
const isProduction = process.env.NODE_ENV === 'production'
const port = process.env.PORT || 5173
const base = process.env.BASE || '/'
const ABORT_DELAY = 10000

// Cached production assets
const templateHtml = isProduction
  ? await fs.readFile('./dist/client/index.html', 'utf-8')
  : ''

// Create Hono app
const app = new Hono()

// Add Vite or respective production middlewares
let vite: ViteDevServer | undefined
if (!isProduction) {
  const { createServer } = await import('vite')
  vite = await createServer({
    server: { middlewareMode: true },
    appType: 'custom',
    base,
  })
  app.use('*', async (c, next) => {
    const rawReq = (c.env as { incoming: http.IncomingMessage }).incoming
    const rawRes = (c.env as { outgoing: http.ServerResponse }).outgoing
    return new Promise<void>((resolve, reject) => {
      vite!.middlewares(rawReq, rawRes, (err?: Error | null) => {
        if (err) return reject(err)
        resolve(next())
      })
    })
  })
} else {
  app.use('*', serveStatic({ root: './dist/client' }))
}

// File-system API routes (like Next.js api/ directory)
// Load all .ts/.tsx files from src/api/ as /api/* routes
const { apiApp, subApps } = await loadApiRoutes()
app.route('/api', apiApp)

// Hono sub-apps (e.g. copilotkit) — must be at root so their basePath routes match correctly.
// Hono's route() re-registers sub-app routes with the parent basePath prefix.
// If a sub-app already has its own basePath (like /api/copilotkit), mounting under /api
// would double the prefix to /api/api/copilotkit. Root mounting avoids this.
for (const subApp of subApps) {
  app.route('', subApp)
}

// Serve HTML
app.all('*', async (c) => {
  try {
    const url = c.req.path.replace(base, '')

    /** @type {string} */
    let template
    let render: (
      url: string,
      options: {
        onShellError(error: unknown): void
        onShellReady(): void
        onError(error: unknown): void
      },
    ) => { pipe: (writable: NodeJS.WritableStream) => void; abort: () => void }
    if (!isProduction) {
      template = await fs.readFile('./index.html', 'utf-8')
      template = await vite!.transformIndexHtml(url, template)
      render = (await vite!.ssrLoadModule('/src/entry-server.tsx')).render
    } else {
      template = templateHtml
      // @ts-ignore -- dist/server/entry-server.js is only available after build
      render = (await import('./dist/server/entry-server.js')).render
    }

    const [htmlStart, htmlEnd] = template.split(`<!--app-html-->`)

    return new Promise<Response>((resolve, reject) => {
      const { pipe, abort } = render(url, {
        onShellError(error) {
          reject(error)
        },
        onShellReady() {
          // Bridge React's Node.js pipe stream to a Web ReadableStream for Hono
          const { readable, writable } = new TransformStream()
          const encoder = new TextEncoder()
          const writer = writable.getWriter()

          const nodeTransform = new Transform({
            transform(chunk, _encoding, callback) {
              const data = typeof chunk === 'string' ? chunk : new Uint8Array(chunk)
              writer.write(data).then(() => callback(), (err) => callback(err as Error))
            },
            flush(callback) {
              writer
                .write(encoder.encode(htmlEnd))
                .then(() => writer.close())
                .then(
                  () => callback(),
                  (err) => callback(err as Error),
                )
            },
          })

          // Write htmlStart, then pipe React's SSR stream
          writer.write(encoder.encode(htmlStart))
          pipe(nodeTransform)

          resolve(
            new Response(readable, {
              status: 200,
              headers: { 'Content-Type': 'text/html' },
            }),
          )
        },
        onError(error: unknown) {
          console.error(error)
        },
      })

      setTimeout(() => abort(), ABORT_DELAY)
    })
  } catch (e) {
    const error = e instanceof Error ? e : new Error(String(e))
    vite?.ssrFixStacktrace(error)
    console.log(error.stack)
    return c.text(error.stack ?? 'Internal Server Error', 500)
  }
})

serve({ fetch: app.fetch, port: Number(port) })

console.log(`Server started at http://localhost:${port}`)
