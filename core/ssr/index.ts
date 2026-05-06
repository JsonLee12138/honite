import type { ViteDevServer } from 'vite';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Transform } from 'node:stream';

export interface SsrHandlerOptions {
  entry: string;
  template: string;
  vite?: ViteDevServer;
}

export function createSsrHandler(options: SsrHandlerOptions) {
  const { entry, template, vite } = options;
  const ABORT_DELAY = 10_000;

  return async (c: any) => {
    const url = c.req.path;

    let templateRaw = await readFile(resolve(process.cwd(), template), 'utf-8');
    let render: (
      url: string,
      options: {
        onShellError: (error: unknown) => void;
        onShellReady: () => void;
        onError: (error: unknown) => void;
      },
    ) => { pipe: (writable: NodeJS.WritableStream) => void; abort: () => void };

    if (vite) {
      const mod = await vite.ssrLoadModule(entry);
      render = mod.render;
      templateRaw = await vite.transformIndexHtml(url, templateRaw);
    }
    else {
      const mod = await import(entry);
      render = mod.render;
    }

    const [htmlStart, htmlEnd] = templateRaw.split('<!--app-html-->');

    return new Promise<Response>((resolveResponse, rejectResponse) => {
      const { pipe, abort } = render(url, {
        onShellError(error: unknown) {
          rejectResponse(error);
        },
        onShellReady() {
          const { readable, writable } = new TransformStream();
          const encoder = new TextEncoder();
          const writer = writable.getWriter();

          const nodeTransform = new Transform({
            transform(chunk, _encoding, callback) {
              const data
                = typeof chunk === 'string'
                  ? encoder.encode(chunk)
                  : new Uint8Array(chunk);
              writer.write(data).then(
                () => callback(),
                err => callback(err as Error),
              );
            },
            flush(callback) {
              writer
                .write(encoder.encode(htmlEnd))
                .then(() => writer.close())
                .then(
                  () => callback(),
                  err => callback(err as Error),
                );
            },
          });

          writer.write(encoder.encode(htmlStart));
          pipe(nodeTransform);

          resolveResponse(
            new Response(readable, {
              headers: { 'Content-Type': 'text/html; charset=utf-8' },
            }),
          );
        },
        onError(error: unknown) {
          console.error('[ssr]', error);
        },
      });

      setTimeout(abort, ABORT_DELAY);
    });
  };
}
