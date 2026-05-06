import path from 'node:path'
import { serve } from '@hono/node-server'
import { createServer } from './core/server'

const app = await createServer({
  apiDir: path.join(process.cwd(), 'src/api'),
  apiPrefix: '/api',
  ssr: { entry: '/src/entry-server.tsx', template: './index.html' },
})

const port = Number(process.env.PORT ?? 5173)
serve({ fetch: app.fetch, port })
console.log(`▶ http://localhost:${port}`)
