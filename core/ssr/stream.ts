import type { RenderToPipeableStreamOptions } from 'react-dom/server';
import { Readable } from 'node:stream';
import { renderToPipeableStream } from 'react-dom/server';

export function createSsrStream(
  element: React.ReactElement,
  options?: RenderToPipeableStreamOptions,
): ReadableStream<Uint8Array> {
  const nodeStream = new Readable({
    read() {},
  });

  renderToPipeableStream(element, {
    ...options,
    onShellReady() {},
  }).pipe(nodeStream as any);

  return new ReadableStream({
    start(controller) {
      nodeStream.on('data', (chunk: Buffer) => {
        controller.enqueue(new Uint8Array(chunk));
      });
      nodeStream.on('end', () => {
        controller.close();
      });
      nodeStream.on('error', (err) => {
        controller.error(err);
      });
    },
  });
}
