import { join, resolve } from 'node:path';
import { devtools } from '@tanstack/devtools-vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const srcDir = resolve(__dirname, './src');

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
});
