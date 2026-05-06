import { describe, it, expect } from 'vitest'
import { createServer } from '../../core/server'
import path from 'node:path'

describe('prod smoke test', () => {
  it('all API routes return non-500', async () => {
    const app = await createServer({
      apiDir: path.join(process.cwd(), 'src/api'),
      apiPrefix: '/api',
    })

    const routes = [
      '/api/hello',
      '/api/users',
      '/api/users/1',
    ]

    for (const route of routes) {
      const res = await app.request(route)
      expect(res.status).toBeLessThan(500)
    }
  })
})
