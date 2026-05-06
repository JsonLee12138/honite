import fs from 'node:fs/promises'
import { Transform } from 'node:stream'
import { Hono } from 'hono'
import {
  CopilotRuntime,
} from '@copilotkit/runtime'
import { createCopilotHonoHandler } from '@copilotkit/runtime/v2/hono'
import { buildCopilotAgents } from './api/copilotkit/agent.ts'

const isProduction = import.meta.env.PROD
const base = import.meta.env.BASE_URL || '/'

const app = new Hono()

// Serve static assets (production only — dev handled by vite dev-server plugin)
if (isProduction) {
  const { serveStatic } = await import('hono/bun')
  app.use('*', serveStatic({ root: './dist/client' }))
}

// CopilotKit API endpoint (v2 AG-UI protocol)
const copilotRuntime = new CopilotRuntime({
  agents: buildCopilotAgents(),
  a2ui: { injectA2UITool: true },
  mcpApps: {
    servers: [
      {
        type: 'http',
        url: process.env.MCP_SERVER_URL || 'https://mcp.excalidraw.com',
        serverId: 'example_mcp_app',
      },
    ],
  },
})

const copilotApp = createCopilotHonoHandler({
  runtime: copilotRuntime.instance,
  basePath: '/api/copilotkit',
})

app.route('', copilotApp)

// SSR handler
app.all('*', async (c) => {
  try {
    const url = c.req.path.replace(base, '')

    let template: string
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
      render = (await import('./entry-server.tsx')).render
    } else {
      template = await fs.readFile('./dist/client/index.html', 'utf-8')
      render = (await import('./dist/server/entry-server.js')).render
    }

    const [htmlStart, htmlEnd] = template.split('<!--app-html-->')

    return new Promise<Response>((resolve, reject) => {
      const { pipe, abort } = render(url, {
        onShellError(error) {
          reject(error)
        },
        onShellReady() {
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

      setTimeout(() => abort(), 10000)
    })
  } catch (e) {
    const error = e instanceof Error ? e : new Error(String(e))
    console.error(error.stack)
    return c.text(error.stack ?? 'Internal Server Error', 500)
  }
})

export default app
