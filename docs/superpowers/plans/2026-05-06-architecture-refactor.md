# 架构重构 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将后端重构为 Hono fs 路由（对齐 Next.js App Router DX），前端迁移至 TanStack Router file-based routing，运行时统一为 Bun。

**Architecture:** 后端使用自定义 fs router 扫描 `src/api/` 目录自动装配 Hono 路由，支持 cascading middleware、SSR、双模式 loader（dev HMR / prod glob）。前端使用 TanStack Router 的 `@tanstack/router-plugin` 自动从 `src/routes/` 生成路由树。`core/` 封装所有框架逻辑，`server.ts` 精简为 10 行入口。

**Tech Stack:** Bun, Hono, Vite, React, TanStack Router, TypeScript

---

## File Structure

```
server.ts                           # 修改：精简为 ~10 行入口
core/
  server.ts                         # 新建：createServer 工厂
  router/
    index.ts                        # 新建：createFsRouter()
    scan.ts                         # 新建：扫描 + 排序
    path.ts                         # 新建：文件路径 → route pattern
    loader.ts                       # 新建：双模式 loader
    middleware.ts                    # 新建：cascading middleware 收集
    types.ts                        # 新建：RouteModule / Handler / Middleware
  ssr/
    index.ts                        # 新建：createSsrHandler
    stream.ts                       # 新建：React Node → Web ReadableStream
  vite/
    middleware.ts                    # 新建：Vite dev middleware → Hono adapter
src/
  api/                              # 修改：迁移现有文件
    users/_store.ts                 # 新建：共享 store
    users/index.ts                  # 修改
    users/[id].ts                   # 修改
    hello.ts                        # 修改
  routes/
    __root.tsx                      # 新建：根布局
    index.tsx                       # 新建：首页
    about.tsx                       # 新建：About 页
  entry-client.tsx                  # 修改
  entry-server.tsx                  # 修改
  routeTree.gen.ts                  # 自动生成
tests/
  core/router/
    path.test.ts                    # 新建
    scan.test.ts                    # 新建
    loader.test.ts                  # 新建
    middleware.test.ts               # 新建
    index.test.ts                   # 新建
```

---

## Task 1: 安装依赖 + 配置 Vite + VSCode

**Files:**
- Modify: `package.json`
- Modify: `vite.config.ts`
- Create: `.vscode/settings.json`

- [ ] **Step 1: 安装 TanStack Router 依赖**

Run:
```bash
cd /Users/jsonlee/Projects/Demo/copilotkit-demo && bun add @tanstack/react-router @tanstack/react-router-devtools @tanstack/react-devtools
```

Run:
```bash
bun add -d @tanstack/router-plugin @tanstack/devtools-vite
```

- [ ] **Step 2: 重写 `vite.config.ts`**

```ts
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
```

⚠️ 插件顺序：`tanstackRouter` **必须先于** `react()`。

- [ ] **Step 3: 创建 `.vscode/settings.json`**

```json
{
  "files.readonlyInclude": { "**/routeTree.gen.ts": true },
  "files.watcherExclude": { "**/routeTree.gen.ts": true },
  "search.exclude": { "**/routeTree.gen.ts": true }
}
```

- [ ] **Step 4: Commit**

```bash
git add package.json bun.lock vite.config.ts .vscode/settings.json
git commit -m "chore: add TanStack Router deps and configure vite + vscode"
```

---

## Task 2: 实现 `core/router/types.ts` — 路由类型定义

**Files:**
- Create: `core/router/types.ts`
- Test: `tests/core/router/types.test.ts`（纯类型文件，无需运行时测试）

- [ ] **Step 1: 创建类型定义**

```ts
import type { Hono } from 'hono'
import type { Context, Next } from 'hono'

export type HTTP_METHODS = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH' | 'OPTIONS' | 'HEAD'

export type Handler = (c: Context) => Response | Promise<Response> | void | Promise<void>
export type Middleware = (c: Context, next: Next) => Promise<void> | void
export type HandlerChain = Handler | Middleware[]

export interface RouteModule {
  GET?: HandlerChain
  POST?: HandlerChain
  PUT?: HandlerChain
  DELETE?: HandlerChain
  PATCH?: HandlerChain
  OPTIONS?: HandlerChain
  HEAD?: HandlerChain
  default?: Hono | Middleware
}

export interface RouteEntry {
  file: string        // absolute path
  pattern: string     // route pattern (e.g. /api/users/:id)
  mod: RouteModule
  middlewares: Middleware[]
}

export interface ScanOptions {
  apiDir: string      // absolute path to api directory
  apiPrefix: string   // e.g. /api
}

export interface ModuleLoader {
  (absPath: string): Promise<RouteModule>
}
```

- [ ] **Step 2: Commit**

```bash
git add core/router/types.ts
git commit -m "feat(router): add type definitions for fs router"
```

---

## Task 3: 实现 `core/router/path.ts` — 路径转换（纯函数 + TDD）

**Files:**
- Create: `core/router/path.ts`
- Create: `tests/core/router/path.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from 'vitest'
import { toRoutePattern } from '../../../core/router/path'

describe('toRoutePattern', () => {
  const apiDir = '/project/src/api'

  it('converts index file to base path', () => {
    expect(toRoutePattern('/project/src/api/hello.ts', apiDir)).toBe('/hello')
  })

  it('converts nested index to parent path', () => {
    expect(toRoutePattern('/project/src/api/users/index.ts', apiDir)).toBe('/users')
  })

  it('converts [id] to :id', () => {
    expect(toRoutePattern('/project/src/api/users/[id].ts', apiDir)).toBe('/users/:id')
  })

  it('converts [...slug] to :slug+', () => {
    expect(toRoutePattern('/project/src/api/posts/[...slug].ts', apiDir)).toBe('/posts/:slug+')
  })

  it('removes (group) segments', () => {
    expect(toRoutePattern('/project/src/api/(internal)/health.ts', apiDir)).toBe('/health')
  })

  it('handles nested (group) segments', () => {
    expect(toRoutePattern('/project/src/api/(internal)/users/[id].ts', apiDir)).toBe('/users/:id')
  })

  it('handles mixed patterns', () => {
    expect(toRoutePattern('/project/src/api/(v2)/posts/[id]/comments/[cid].ts', apiDir)).toBe('/posts/:id/comments/:cid')
  })

  it('ignores underscore-prefixed files', () => {
    expect(toRoutePattern('/project/src/api/users/_store.ts', apiDir)).toBeNull()
  })

  it('ignores middleware.ts files', () => {
    expect(toRoutePattern('/project/src/api/users/middleware.ts', apiDir)).toBeNull()
  })

  it('strips .tsx extension', () => {
    expect(toRoutePattern('/project/src/api/hello.tsx', apiDir)).toBe('/hello')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run:
```bash
cd /Users/jsonlee/Projects/Demo/copilotkit-demo && bun vitest run tests/core/router/path.test.ts
```

Expected: FAIL with "cannot find module" or "function not defined"

- [ ] **Step 3: Write implementation**

```ts
import { relative, sep } from 'node:path'

/**
 * Convert an absolute file path to a Hono route pattern.
 * Returns null for non-route files (middleware.ts, _prefix files).
 */
export function toRoutePattern(filePath: string, apiDir: string): string | null {
  const rel = relative(apiDir, filePath)

  // Skip middleware files
  if (rel.endsWith('/middleware.ts') || rel === 'middleware.ts') return null

  // Skip underscore-prefixed files
  const segments = rel.split(sep)
  if (segments.some(s => s.startsWith('_'))) return null

  // Remove extension
  const withoutExt = rel.replace(/\.(ts|tsx)$/, '')

  // Remove index suffix
  const withoutIndex = withoutExt.replace(/\/index$/, '')

  // Convert to route pattern
  const pattern = withoutIndex
    // Remove (group) segments
    .replace(/\([^)]+\)\//g, '')
    .replace(/\([^)]+\)$/g, '')
    // [...param] → :param+
    .replace(/\[\.\.\.(\w+)\]/g, ':$1+')
    // [param] → :param
    .replace(/\[(\w+)\]/g, ':$1')

  return '/' + pattern
}
```

- [ ] **Step 4: Run test to verify it passes**

Run:
```bash
cd /Users/jsonlee/Projects/Demo/copilotkit-demo && bun vitest run tests/core/router/path.test.ts
```

Expected: All tests PASS

- [ ] **Step 5: Commit**

```bash
git add core/router/path.ts tests/core/router/path.test.ts
git commit -m "feat(router): implement path.ts with TDD for route pattern conversion"
```

---

## Task 4: 实现 `core/router/scan.ts` — 文件扫描 + 排序

**Files:**
- Create: `core/router/scan.ts`
- Create: `tests/core/router/scan.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { scanApiFiles } from '../../../core/router/scan'

describe('scanApiFiles', () => {
  const apiDir = '/project/src/api'

  beforeEach(() => {
    vi.unstubAllGlobals()
  })

  it('scans ts/tsx files from api directory', async () => {
    vi.stubGlobal('import.meta', {
      glob: vi.fn(() => ({
        '/src/api/hello.ts': {},
        '/src/api/users/index.ts': {},
        '/src/api/users/[id].ts': {},
      }))
    })

    const files = await scanApiFiles(apiDir, '/src/api')
    expect(files).toHaveLength(3)
  })

  it('excludes middleware.ts files', async () => {
    vi.stubGlobal('import.meta', {
      glob: vi.fn(() => ({
        '/src/api/hello.ts': {},
        '/src/api/middleware.ts': {},
        '/src/api/users/middleware.ts': {},
      }))
    })

    const files = await scanApiFiles(apiDir, '/src/api')
    expect(files).toHaveLength(1)
    expect(files[0]).toContain('hello.ts')
  })

  it('excludes underscore-prefixed files', async () => {
    vi.stubGlobal('import.meta', {
      glob: vi.fn(() => ({
        '/src/api/hello.ts': {},
        '/src/api/users/_store.ts': {},
      }))
    })

    const files = await scanApiFiles(apiDir, '/src/api')
    expect(files).toHaveLength(1)
  })

  it('sorts static routes before dynamic', async () => {
    vi.stubGlobal('import.meta', {
      glob: vi.fn(() => ({
        '/src/api/users/[id].ts': {},
        '/src/api/users/me.ts': {},
        '/src/api/users/index.ts': {},
      }))
    })

    const files = await scanApiFiles(apiDir, '/src/api')
    // index (static, depth 2) before me (static, depth 2) before [id] (dynamic)
    const patterns = files.map(f => {
      const { toRoutePattern } = require('../../../core/router/path')
      return toRoutePattern(f.replace('/src/', '/project/src/'), apiDir)
    })
    expect(patterns).toEqual(['/users', '/users/me', '/users/:id'])
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run:
```bash
cd /Users/jsonlee/Projects/Demo/copilotkit-demo && bun vitest run tests/core/router/scan.test.ts
```

Expected: FAIL

- [ ] **Step 3: Write implementation**

```ts
import { join, sep } from 'node:path'
import { toRoutePattern } from './path'

const glob = import.meta.glob

/**
 * Scan apiDir for route files, filter out non-routes, sort by specificity.
 * Returns array of absolute file paths.
 */
export async function scanApiFiles(apiDir: string, srcApiPrefix: string): Promise<string[]> {
  // Vite glob returns keys like '/src/api/**/*.{ts,tsx}'
  const pattern = srcApiPrefix + '/**/*.{ts,tsx}'
  const modules = glob(pattern, { eager: true }) as Record<string, unknown>

  const absApiDir = apiDir  // already absolute

  // Map glob keys to absolute paths and filter non-routes
  const files: string[] = []
  for (const key of Object.keys(modules)) {
    // glob key is like '/src/api/hello.ts', convert to absolute
    const absPath = join(process.cwd(), key.startsWith('/') ? key.slice(1) : key)
    const pattern = toRoutePattern(absPath, absApiDir)
    if (pattern !== null) {
      files.push(absPath)
    }
  }

  // Sort: static routes before dynamic, more specific first
  return files.sort((a, b) => {
    const pa = toRoutePattern(a, absApiDir)!
    const pb = toRoutePattern(b, absApiDir)!
    return compareRouteSpecificity(pa, pb)
  })
}

/**
 * Compare two route patterns for registration order.
 * Static routes before dynamic, more segments before fewer.
 */
function compareRouteSpecificity(a: string, b: string): number {
  const segsA = a.split('/').filter(Boolean)
  const segsB = b.split('/').filter(Boolean)

  // More segments first (deeper routes first)
  if (segsA.length !== segsB.length) return segsB.length - segsA.length

  // Static segments before dynamic
  for (let i = 0; i < segsA.length; i++) {
    const aIsDynamic = segsA[i].startsWith(':')
    const bIsDynamic = segsB[i].startsWith(':')
    if (aIsDynamic !== bIsDynamic) return aIsDynamic ? 1 : -1
  }

  // Lexicographic order for same specificity
  return a.localeCompare(b)
}
```

- [ ] **Step 4: Run test to verify it passes**

Run:
```bash
cd /Users/jsonlee/Projects/Demo/copilotkit-demo && bun vitest run tests/core/router/scan.test.ts
```

Expected: All tests PASS

- [ ] **Step 5: Commit**

```bash
git add core/router/scan.ts tests/core/router/scan.test.ts
git commit -m "feat(router): implement scan.ts for file discovery and route sorting"
```

---

## Task 5: 实现 `core/router/loader.ts` — 双模式模块加载器

**Files:**
- Create: `core/router/loader.ts`
- Create: `tests/core/router/loader.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createModuleLoader } from '../../../core/router/loader'

describe('createModuleLoader', () => {
  beforeEach(() => {
    vi.unstubAllGlobals()
  })

  it('returns vite loader when vite server provided', async () => {
    const mockVite = {
      ssrLoadModule: vi.fn().mockResolvedValue({ GET: vi.fn() })
    } as any

    const loader = createModuleLoader(mockVite)
    const mod = await loader('/project/src/api/hello.ts')

    expect(mockVite.ssrLoadModule).toHaveBeenCalledWith('/project/src/api/hello.ts')
    expect(mod.GET).toBeDefined()
  })

  it('returns glob loader when no vite server', async () => {
    vi.stubGlobal('import.meta', {
      glob: vi.fn(() => ({
        '/src/api/hello.ts': { GET: 'hello-handler' }
      }))
    })

    const loader = createModuleLoader(undefined)
    // The loader needs to resolve /project/src/api/hello.ts → /src/api/hello.ts
    const mod = await loader('/project/src/api/hello.ts')
    expect(mod.GET).toBe('hello-handler')
  })

  it('throws when glob key not found in prod', async () => {
    vi.stubGlobal('import.meta', {
      glob: vi.fn(() => ({}))
    })

    const loader = createModuleLoader(undefined)
    await expect(loader('/project/src/api/missing.ts')).rejects.toThrow('missing')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run:
```bash
cd /Users/jsonlee/Projects/Demo/copilotkit-demo && bun vitest run tests/core/router/loader.test.ts
```

Expected: FAIL

- [ ] **Step 3: Write implementation**

```ts
import type { RouteModule } from './types'

const glob = import.meta.glob

// Prod: static glob — keys are literal '/src/api/...'
const prodModules = glob('/src/api/**/*.{ts,tsx}', { eager: true })

export function createModuleLoader(vite?: any) {
  if (vite) {
    // Dev: use Vite's SSR module loader for HMR
    return async (absPath: string): Promise<RouteModule> => {
      return vite.ssrLoadModule(absPath)
    }
  }

  // Prod: look up from eager glob
  return async (absPath: string): Promise<RouteModule> => {
    // Convert absolute path to glob key
    const key = '/src/api/' + absPath.split('/src/api/')[1]
    const mod = prodModules[key]
    if (!mod) throw new Error(`[router] missing prod module: ${key}`)
    return mod as RouteModule
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run:
```bash
cd /Users/jsonlee/Projects/Demo/copilotkit-demo && bun vitest run tests/core/router/loader.test.ts
```

Expected: All tests PASS

- [ ] **Step 5: Commit**

```bash
git add core/router/loader.ts tests/core/router/loader.test.ts
git commit -m "feat(router): implement dual-mode module loader (dev HMR / prod glob)"
```

---

## Task 6: 实现 `core/router/middleware.ts` — Cascading Middleware 收集

**Files:**
- Create: `core/router/middleware.ts`
- Create: `tests/core/router/middleware.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect, vi } from 'vitest'
import { collectCascade } from '../../../core/router/middleware'

describe('collectCascade', () => {
  it('collects middleware from parent directories', async () => {
    const load = vi.fn().mockResolvedValue({ default: vi.fn() })
    const exists = vi.fn().mockResolvedValue(true)

    const middlewares = await collectCascade(
      '/project/src/api/users/[id].ts',
      '/project/src/api',
      load,
      exists
    )

    // Should check: src/api/middleware.ts, src/api/users/middleware.ts
    expect(exists).toHaveBeenCalledWith('/project/src/api/middleware.ts')
    expect(exists).toHaveBeenCalledWith('/project/src/api/users/middleware.ts')
    expect(middlewares).toHaveLength(2)
  })

  it('skips non-existent middleware files', async () => {
    const load = vi.fn()
    const exists = vi.fn().mockResolvedValue(false)

    const middlewares = await collectCascade(
      '/project/src/api/hello.ts',
      '/project/src/api',
      load,
      exists
    )

    expect(middlewares).toHaveLength(0)
    expect(load).not.toHaveBeenCalled()
  })

  it('returns middleware in correct execution order (root first)', async () => {
    const rootMw = vi.fn()
    const usersMw = vi.fn()
    const load = vi.fn()
      .mockResolvedValueOnce({ default: rootMw })
      .mockResolvedValueOnce({ default: usersMw })
    const exists = vi.fn().mockResolvedValue(true)

    const middlewares = await collectCascade(
      '/project/src/api/users/[id].ts',
      '/project/src/api',
      load,
      exists
    )

    // Root middleware first, then users middleware
    expect(middlewares[0]).toBe(rootMw)
    expect(middlewares[1]).toBe(usersMw)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run:
```bash
cd /Users/jsonlee/Projects/Demo/copilotkit-demo && bun vitest run tests/core/router/middleware.test.ts
```

Expected: FAIL

- [ ] **Step 3: Write implementation**

```ts
import { dirname, join } from 'node:path'
import type { Middleware } from './types'

/**
 * Collect cascading middleware.ts files from the route's directory up to apiDir.
 * Returns array in execution order (root first, then deeper).
 */
export async function collectCascade(
  routeFile: string,
  apiDir: string,
  loader: (path: string) => Promise<any>,
  exists: (path: string) => Promise<boolean>
): Promise<Middleware[]> {
  const middlewares: Middleware[] = []
  let dir = dirname(routeFile)

  // Walk up from route directory to apiDir
  const candidates: string[] = []
  while (dir.startsWith(apiDir) && dir !== apiDir) {
    candidates.push(join(dir, 'middleware.ts'))
    dir = dirname(dir)
  }
  // Also check apiDir itself
  candidates.push(join(apiDir, 'middleware.ts'))

  // Check existence and load (in reverse order = root first)
  candidates.reverse()
  for (const mwPath of candidates) {
    if (await exists(mwPath)) {
      const mod = await loader(mwPath)
      if (mod.default) {
        middlewares.push(mod.default)
      }
    }
  }

  return middlewares
}
```

- [ ] **Step 4: Run test to verify it passes**

Run:
```bash
cd /Users/jsonlee/Projects/Demo/copilotkit-demo && bun vitest run tests/core/router/middleware.test.ts
```

Expected: All tests PASS

- [ ] **Step 5: Commit**

```bash
git add core/router/middleware.ts tests/core/router/middleware.test.ts
git commit -m "feat(router): implement cascading middleware collection"
```

---

## Task 7: 实现 `core/router/index.ts` — 核心 fs router 装配

**Files:**
- Create: `core/router/index.ts`
- Create: `tests/core/router/index.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createFsRouter } from '../../../core/router'
import type { Hono } from 'hono'

describe('createFsRouter', () => {
  beforeEach(() => {
    vi.unstubAllGlobals()
  })

  it('creates a Hono app with registered routes', async () => {
    const handler = vi.fn((c: any) => c.json({ ok: true }))

    vi.stubGlobal('import.meta', {
      glob: vi.fn(() => ({
        '/src/api/hello.ts': { GET: handler }
      }))
    })

    const router = await createFsRouter({
      apiDir: '/project/src/api',
      apiPrefix: '/src/api',
      loader: async () => ({ GET: handler }),
      middlewareExists: async () => false,
    })

    // Verify it's a Hono app (has the fetch method)
    expect(typeof router.fetch).toBe('function')
  })

  it('registers sub-app when default export is Hono instance', async () => {
    const { Hono } = await import('hono')
    const sub = new Hono().get('/test', (c: any) => c.json({ sub: true }))

    vi.stubGlobal('import.meta', {
      glob: vi.fn(() => ({
        '/src/api/copilotkit.ts': { default: sub }
      }))
    })

    const router = await createFsRouter({
      apiDir: '/project/src/api',
      apiPrefix: '/src/api',
      loader: async () => ({ default: sub }),
      middlewareExists: async () => false,
    })

    expect(typeof router.fetch).toBe('function')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run:
```bash
cd /Users/jsonlee/Projects/Demo/copilotkit-demo && bun vitest run tests/core/router/index.test.ts
```

Expected: FAIL

- [ ] **Step 3: Write implementation**

```ts
import { Hono } from 'hono'
import { scanApiFiles } from './scan'
import { toRoutePattern } from './path'
import { collectCascade } from './middleware'
import type { RouteModule, HandlerChain, HTTP_METHODS } from './types'

const METHODS: HTTP_METHODS[] = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS', 'HEAD']

export interface FsRouterOptions {
  apiDir: string
  apiPrefix: string     // glob prefix, e.g. '/src/api'
  loader: (absPath: string) => Promise<RouteModule>
  middlewareExists: (path: string) => Promise<boolean>
}

/**
 * Create a Hono router from the file-system API directory.
 */
export async function createFsRouter(options: FsRouterOptions): Promise<Hono> {
  const { apiDir, apiPrefix, loader, middlewareExists } = options
  const app = new Hono()

  const files = await scanApiFiles(apiDir, apiPrefix)

  for (const file of files) {
    const mod = await loader(file)
    const pattern = toRoutePattern(file, apiDir)

    // Sub-app mode: default export is a Hono instance
    if (mod.default instanceof Hono) {
      app.route(pattern, mod.default)
      continue
    }

    // Collect cascading middleware
    const cascade = await collectCascade(
      file, apiDir,
      loader,
      middlewareExists
    )

    // Register handlers for each HTTP method
    for (const method of METHODS) {
      const exp = mod[method]
      if (!exp) continue

      const handlers: HandlerChain[] = Array.isArray(exp) ? exp : [exp]
      app[method.toLowerCase()](pattern, ...cascade, ...handlers)
    }
  }

  return app
}
```

- [ ] **Step 4: Run test to verify it passes**

Run:
```bash
cd /Users/jsonlee/Projects/Demo/copilotkit-demo && bun vitest run tests/core/router/index.test.ts
```

Expected: All tests PASS

- [ ] **Step 5: Commit**

```bash
git add core/router/index.ts tests/core/router/index.test.ts
git commit -m "feat(router): implement createFsRouter core assembly"
```

---

## Task 8: 实现 `core/vite/middleware.ts` — Vite Dev Server 适配

**Files:**
- Create: `core/vite/middleware.ts`

- [ ] **Step 1: Create the Vite middleware adapter**

```ts
import type { ViteDevServer } from 'vite'
import type { Next } from 'hono'

/**
 * Create Hono middleware that delegates to Vite dev server.
 */
export function viteMiddleware(vite: ViteDevServer) {
  return async (c: any, next: Next) => {
    // Skip API routes — they go to the fs router
    if (c.req.path.startsWith('/api')) {
      return next()
    }

    return new Promise<void>((resolve, reject) => {
      vite.middlewares(c.env.incoming, c.env.outgoing, (err: any) => {
        if (err) reject(err)
        else resolve()
      })
    })
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add core/vite/middleware.ts
git commit -m "feat(vite): add Vite dev middleware Hono adapter"
```

---

## Task 9: 实现 `core/ssr/` — SSR 渲染

**Files:**
- Create: `core/ssr/stream.ts`
- Create: `core/ssr/index.ts`

- [ ] **Step 1: Create stream.ts — React Node to Web ReadableStream**

```ts
import type { ReadableStream } from 'node:stream'
import { renderToPipeableStream, type RenderToPipeableStreamOptions } from 'react-dom/server'

/**
 * Convert React renderToPipeableStream to Web ReadableStream.
 */
export function createSsrStream(
  element: React.ReactElement,
  options?: RenderToPipeableStreamOptions
): ReadableStream<Uint8Array> {
  const { pipe } = renderToPipeableStream(element, options)

  return new ReadableStream({
    start(controller) {
      pipe({
        read(size: number) {
          // Node stream → Web stream bridge
          // pipe() writes to this object
        },
        // Minimal Writable implementation for pipe()
      } as any)
    },
  })
}
```

> Note: 实际实现中 `renderToPipeableStream` 的 pipe 目标需要一个兼容 Node Writable 的对象。下面是更完整的实现：

```ts
import { renderToPipeableStream, type RenderToPipeableStreamOptions } from 'react-dom/server'
import { Readable } from 'node:stream'

/**
 * Render React element to Web ReadableStream for Hono streaming response.
 */
export function createSsrStream(
  element: React.ReactElement,
  options?: RenderToPipeableStreamOptions
): ReadableStream<Uint8Array> {
  const nodeStream = new Readable({
    read() {},  // no-op, pipe will drive reads
  })

  renderToPipeableStream(element, {
    ...options,
    onShellReady() {
      // Pipe to our readable stream when shell is ready
    },
  }).pipe(nodeStream as any)

  // Convert Node Readable to Web ReadableStream
  return new ReadableStream({
    start(controller) {
      nodeStream.on('data', (chunk: Buffer) => {
        controller.enqueue(new Uint8Array(chunk))
      })
      nodeStream.on('end', () => {
        controller.close()
      })
      nodeStream.on('error', (err) => {
        controller.error(err)
      })
    },
  })
}
```

- [ ] **Step 2: Create index.ts — SSR handler factory**

```ts
import type { ViteDevServer } from 'vite'
import { read } from 'node:fs/promises'
import { join, resolve } from 'node:path'

export interface SsrHandlerOptions {
  entry: string       // e.g. '/src/entry-server.tsx'
  template: string    // e.g. './index.html'
  vite?: ViteDevServer
}

/**
 * Create Hono handler for SSR fallback.
 */
export function createSsrHandler(options: SsrHandlerOptions) {
  const { entry, template, vite } = options

  return async (c: any) => {
    const url = c.req.url

    // Read HTML template
    let templateRaw = await read(
      resolve(process.cwd(), template),
      'utf-8'
    )

    let render: (url: string) => Promise<ReadableStream>

    if (vite) {
      // Dev: use Vite to transform entry
      const mod = await vite.ssrLoadModule(entry)
      render = mod.render
      templateRaw = await vite.transformIndexHtml(url, templateRaw)
    } else {
      // Prod: import built entry
      const mod = await import(entry)
      render = mod.render
    }

    const stream = await render(url)

    return new Response(stream, {
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    })
  }
}
```

- [ ] **Step 3: Commit**

```bash
git add core/ssr/stream.ts core/ssr/index.ts
git commit -m "feat(ssr): implement SSR streaming handler"
```

---

## Task 10: 实现 `core/server.ts` — 服务器工厂

**Files:**
- Create: `core/server.ts`

- [ ] **Step 1: Create the server factory**

```ts
import { Hono } from 'hono'
import { logger } from 'hono/logger'
import { createFsRouter } from './router'
import { createModuleLoader } from './router/loader'
import { viteMiddleware } from './vite/middleware'
import { createSsrHandler } from './ssr'
import type { ViteDevServer } from 'vite'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

export interface ServerOptions {
  apiDir: string
  apiPrefix?: string
  ssr?: {
    entry: string
    template: string
  }
}

export async function createServer(options: ServerOptions) {
  const { apiDir, apiPrefix = '/api', ssr } = options
  const app = new Hono()

  // Global middleware
  app.use('*', logger())

  // Detect dev vs prod
  const isDev = process.env.NODE_ENV !== 'production'
  let vite: ViteDevServer | undefined

  if (isDev) {
    const { createServer: createVite } = await import('vite')
    vite = await createVite({
      server: { middlewareMode: true },
      appType: 'custom',
    })
    app.use('*', viteMiddleware(vite))
  }

  // Build fs router
  const loader = createModuleLoader(vite)
  const middlewareExists = async (path: string) => existsSync(path)

  const apiRouter = await createFsRouter({
    apiDir,
    apiPrefix: '/src/api',
    loader,
    middlewareExists,
  })

  app.route(apiPrefix, apiRouter)

  // SSR fallback (only for non-API routes)
  if (ssr) {
    app.get('*', createSsrHandler({
      ...ssr,
      vite,
    }))
  }

  // 404
  app.notFound((c) => c.json({ error: 'Not Found' }, 404))

  // Error handler
  app.onError((err, c) => {
    console.error('[server]', err)
    return c.json({ error: 'Internal Server Error' }, 500)
  })

  return app
}
```

- [ ] **Step 2: Commit**

```bash
git add core/server.ts
git commit -m "feat(server): implement createServer factory"
```

---

## Task 11: 重写 `server.ts` — 精简入口

**Files:**
- Modify: `server.ts`

- [ ] **Step 1: Replace server.ts**

```ts
import path from 'node:path'
import { serve } from '@hono/node-server'
import { createServer } from './core/server'

const app = await createServer({
  apiDir: path.join(process.cwd(), 'src/api'),
  apiPrefix: '/api',
  ssr: { entry: '/src/entry-server.tsx', template: './index.html' },
})

const port = Number(process.env.PORT ?? 5173)
serve({ fetch: app.fetch, port })
console.log(`▶ http://localhost:${port}`)
```

- [ ] **Step 2: Commit**

```bash
git add server.ts
git commit -m "refactor: simplify server.ts to ~10 line entry point"
```

---

## Task 12: 迁移 API 文件 + 抽取 users store

**Files:**
- Create: `src/api/users/_store.ts`
- Modify: `src/api/users/index.ts`
- Modify: `src/api/users/[id].ts`
- Modify: `src/api/hello.ts`

- [ ] **Step 1: Create shared store**

```ts
// src/api/users/_store.ts — non-route file (underscore prefix)
export interface User {
  id: string
  name: string
  email: string
}

export const users: User[] = [
  { id: '1', name: 'Alice', email: 'alice@example.com' },
  { id: '2', name: 'Bob', email: 'bob@example.com' },
]
```

- [ ] **Step 2: Update `src/api/users/index.ts`**

```ts
import { users } from './_store'

export const GET = (c: any) => c.json(users)
export const POST = async (c: any) => {
  const body = await c.req.json()
  const user = { id: String(users.length + 1), ...body }
  users.push(user)
  return c.json(user, 201)
}
```

- [ ] **Step 3: Update `src/api/users/[id].ts`**

```ts
import { users } from './_store'

export const GET = (c: any) => {
  const user = users.find(u => u.id === c.req.param('id'))
  if (!user) return c.json({ error: 'Not found' }, 404)
  return c.json(user)
}

export const DELETE = (c: any) => {
  const idx = users.findIndex(u => u.id === c.req.param('id'))
  if (idx === -1) return c.json({ error: 'Not found' }, 404)
  users.splice(idx, 1)
  return c.json({ ok: true })
}
```

- [ ] **Step 4: Update `src/api/hello.ts`**

```ts
export const GET = (c: any) => c.json({ message: 'Hello from Hono fs router!' })
```

- [ ] **Step 5: Commit**

```bash
git add src/api/
git commit -m "refactor(api): migrate files to new protocol and extract shared store"
```

---

## Task 13: 创建前端路由文件 + 改造 entry 文件

**Files:**
- Create: `src/routes/__root.tsx`
- Create: `src/routes/index.tsx`
- Create: `src/routes/about.tsx`
- Modify: `src/entry-client.tsx`
- Modify: `src/entry-server.tsx`

- [ ] **Step 1: Create `src/routes/__root.tsx`**

```tsx
import { createRootRoute, Outlet, Link } from '@tanstack/react-router'

export const Route = createRootRoute({
  component: () => (
    <div>
      <nav>
        <Link to="/">Home</Link>
        {' | '}
        <Link to="/about">About</Link>
      </nav>
      <Outlet />
    </div>
  ),
})
```

- [ ] **Step 2: Create `src/routes/index.tsx`**

```tsx
import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/')({
  component: Home,
})

function Home() {
  return <h1>Home</h1>
}
```

- [ ] **Step 3: Create `src/routes/about.tsx`**

```tsx
import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/about')({
  component: About,
})

function About() {
  return <h1>About</h1>
}
```

- [ ] **Step 4: Update `src/entry-client.tsx`**

```tsx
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
```

- [ ] **Step 5: Update `src/entry-server.tsx`**

```tsx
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
```

- [ ] **Step 6: Commit**

```bash
git add src/routes/ src/entry-client.tsx src/entry-server.tsx
git commit -m "feat(frontend): create TanStack Router routes and update entry files"
```

---

## Task 14: 清理 + 删除死文件

**Files:**
- Delete: `src/entry.tsx`
- Delete: `core/api-loader.ts`（if exists）

- [ ] **Step 1: Delete dead files**

```bash
rm -f src/entry.tsx core/api-loader.ts
```

- [ ] **Step 2: Commit**

```bash
git add -A
git commit -m "chore: remove dead files (src/entry.tsx, core/api-loader.ts)"
```

---

## Task 15: Prod 烟测 — 全路由遍历

**Files:**
- Create: `tests/smoke/prod.test.ts`

- [ ] **Step 1: Write smoke test**

```ts
import { describe, it, expect } from 'vitest'
import { createServer } from '../../core/server'
import path from 'node:path'

describe('prod smoke test', () => {
  it('all API routes return non-500', async () => {
    const app = await createServer({
      apiDir: path.join(process.cwd(), 'src/api'),
      apiPrefix: '/api',
    })

    const routes = [
      '/api/hello',
      '/api/users',
      '/api/users/1',
    ]

    for (const route of routes) {
      const res = await app.request(route)
      expect(res.status).toBeLessThan(500)
    }
  })
})
```

- [ ] **Step 2: Run smoke test**

Run:
```bash
cd /Users/jsonlee/Projects/Demo/copilotkit-demo && bun vitest run tests/smoke/prod.test.ts
```

Expected: All routes return < 500

- [ ] **Step 3: Commit**

```bash
git add tests/smoke/prod.test.ts
git commit -m "test: add prod smoke test for all API routes"
```

---

## Task 16: Build 验证

- [ ] **Step 1: Run build**

Run:
```bash
cd /Users/jsonlee/Projects/Demo/copilotkit-demo && bun run build
```

Expected: Build completes without errors

- [ ] **Step 2: Run preview and test routes**

Run:
```bash
bun run preview &
sleep 2
curl http://localhost:5173/api/hello
curl http://localhost:5173/api/users
curl http://localhost:5173/
```

Expected: All return valid responses

- [ ] **Step 3: Final commit (if any fixes needed)**

```bash
git add -A
git commit -m "fix: resolve build issues for prod smoke test"
```
