import './index.css'
import { StrictMode } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { createRouter, RouterProvider } from '@tanstack/react-router'
import { TanStackDevtools } from '@tanstack/react-devtools'
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools'
import { routeTree } from './routeTree.gen'

const router = createRouter({ routeTree })

declare module '@tanstack/react-router' {
  interface Register { router: typeof router }
}

hydrateRoot(
  document.getElementById('root')!,
  <StrictMode>
    <RouterProvider router={router} />
    {import.meta.env.DEV && (
      <TanStackDevtools
        plugins={[{ name: 'TanStack Router', render: <TanStackRouterDevtoolsPanel router={router} /> }]}
      />
    )}
  </StrictMode>,
)
