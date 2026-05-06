import type { ViteDevServer } from 'vite'
import type { Next } from 'hono'

export function viteMiddleware(vite: ViteDevServer) {
  return async (c: any, next: Next) => {
    if (c.req.path.startsWith('/api')) {
      return next()
    }

    return new Promise<void>((resolve, reject) => {
      vite.middlewares(c.env.incoming, c.env.outgoing, (err: any) => {
        if (err) reject(err)
        else resolve()
      })
    })
  }
}
