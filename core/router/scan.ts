import { join } from 'node:path'
import { toRoutePattern } from './path'
import { globModules } from './glob'

export async function scanApiFiles(apiDir: string, srcApiPrefix: string): Promise<string[]> {
  const pattern = srcApiPrefix + '/**/*.{ts,tsx}'
  const modules = globModules(pattern)

  const absApiDir = apiDir

  const files: string[] = []
  for (const key of Object.keys(modules)) {
    const absPath = join(process.cwd(), key.startsWith('/') ? key.slice(1) : key)
    const routePattern = toRoutePattern(absPath, absApiDir)
    if (routePattern !== null) {
      files.push(key)
    }
  }

  return files.sort((a, b) => {
    const absA = join(process.cwd(), a.startsWith('/') ? a.slice(1) : a)
    const absB = join(process.cwd(), b.startsWith('/') ? b.slice(1) : b)
    const pa = toRoutePattern(absA, absApiDir)!
    const pb = toRoutePattern(absB, absApiDir)!
    return compareRouteSpecificity(pa, pb)
  })
}

function compareRouteSpecificity(a: string, b: string): number {
  const segsA = a.split('/').filter(Boolean)
  const segsB = b.split('/').filter(Boolean)

  if (segsA.length !== segsB.length) return segsA.length - segsB.length

  for (let i = 0; i < segsA.length; i++) {
    const aIsDynamic = segsA[i].startsWith(':')
    const bIsDynamic = segsB[i].startsWith(':')
    if (aIsDynamic !== bIsDynamic) return aIsDynamic ? 1 : -1
  }

  return a.localeCompare(b)
}
