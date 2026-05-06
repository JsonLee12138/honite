import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  ssr: {
    // Force CopilotKit packages through Vite pipeline (handles CSS imports)
    noExternal: [/@copilotkit\/.*/],
  },
})
