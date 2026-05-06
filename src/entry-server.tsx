import { StrictMode } from 'react'
import { renderToPipeableStream, type RenderToPipeableStreamOptions } from 'react-dom/server'
import { createRouter, RouterProvider, createMemoryHistory } from '@tanstack/react-router'
import { routeTree } from './routeTree.gen'

export function render(url: string, options?: RenderToPipeableStreamOptions) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [url] }),
  })
  return renderToPipeableStream(
    <StrictMode><RouterProvider router={router} /></StrictMode>,
    options,
  )
}
