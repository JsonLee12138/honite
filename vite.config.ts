import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import { devtools } from '@tanstack/devtools-vite'
import { resolve, join } from 'node:path'

const srcDir = resolve(__dirname, './src')

export default defineConfig({
  plugins: [
    devtools({ removeDevtoolsOnBuild: true }),
    tanstackRouter({
      target: 'react',
      autoCodeSplitting: true,
      routesDirectory: join(srcDir, './routes'),
      generatedRouteTree: join(srcDir, './routeTree.gen.ts'),
      quoteStyle: 'single',
    }),
    react(),
  ],
  ssr: { noExternal: [/@copilotkit\/.*/] },
})
