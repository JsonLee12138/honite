import type { RouteModule } from './types'
import { globModules } from './glob'

export function createModuleLoader(vite?: any) {
  if (vite) {
    return async (absPath: string): Promise<RouteModule> => {
      return vite.ssrLoadModule(absPath)
    }
  }

  const prodModules = globModules('/src/api/**/*.{ts,tsx}') as Record<string, RouteModule>

  return async (absPath: string): Promise<RouteModule> => {
    const key = '/src/api/' + absPath.split('/src/api/')[1]
    const mod = prodModules[key]
    if (!mod) throw new Error(`[router] missing prod module: ${key}`)
    return mod
  }
}
