import type { ViteDevServer } from 'vite'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

export interface SsrHandlerOptions {
  entry: string
  template: string
  vite?: ViteDevServer
}

export function createSsrHandler(options: SsrHandlerOptions) {
  const { entry, template, vite } = options

  return async (c: any) => {
    const url = c.req.url

    let templateRaw = await readFile(resolve(process.cwd(), template), 'utf-8')

    let render: (url: string) => Promise<ReadableStream>

    if (vite) {
      const mod = await vite.ssrLoadModule(entry)
      render = mod.render
      templateRaw = await vite.transformIndexHtml(url, templateRaw)
    } else {
      const mod = await import(entry)
      render = mod.render
    }

    const stream = await render(url)

    return new Response(stream, {
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    })
  }
}
