import type { RenderToPipeableStreamOptions } from 'react-dom/server';
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { StrictMode } from 'react';
import { renderToPipeableStream } from 'react-dom/server';
import { routeTree } from './routeTree.gen';

export function render(url: string, options?: RenderToPipeableStreamOptions) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [url] }),
  });
  return renderToPipeableStream(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
    options,
  );
}
