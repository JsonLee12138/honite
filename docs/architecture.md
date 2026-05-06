# 架构重构开发文档

> 范围：fs 路由化的 API 层 + 前端 TanStack Router fs 路由 + 精简 server.ts。
> CopilotKit 集成留待下一轮。

## 0. 目标

- 后端：Hono fs 路由（Next.js DX），逻辑全部下沉到 `core/`
- 前端：Vite + React + **TanStack Router**（file-based routing）
- 运行时：Bun（dev `bun --hot`，prod `bun server.ts`）
- 严格区分前后端目录：`src/api/` vs `src/routes/`

## 1. 目录结构

```
server.ts                       # ~10 行入口
core/
  server.ts                     # createServer({ apiDir, ssr })
  router/
    index.ts                    # createFsRouter()
    scan.ts                     # 扫描 + 排序
    path.ts                     # 文件路径 → route pattern（纯函数）
    loader.ts                   # 双模式：dev=ssrLoadModule / prod=native import
    middleware.ts               # cascading middleware.ts 收集
    types.ts                    # RouteModule / Handler / Middleware
  ssr/
    index.ts                    # createSsrHandler({ entry, template, vite })
    stream.ts                   # React Node-pipe → Web ReadableStream
src/
  api/                          # 后端 fs 路由
    hello.ts                    # /api/hello
    users/
      middleware.ts             # /api/users/* cascading
      index.ts                  # /api/users
      [id].ts                   # /api/users/:id
  routes/                       # 前端 TanStack Router fs 路由
    __root.tsx                  # 根布局
    index.tsx                   # /
    about.tsx                   # /about
  components/                   # 共享 UI
  shared/                       # 跨端常量/类型（无副作用）
  routeTree.gen.ts              # ⚠️ 自动生成，禁手改
  entry-client.tsx
  entry-server.tsx
docs/
  architecture.md               # 本文件
```

## 2. 后端：Hono fs 路由设计

### 2.1 路由约定（对齐 Next.js App Router）

| 文件                           | 路由                                  |
| ------------------------------ | ------------------------------------- |
| `src/api/hello.ts`             | `/api/hello`                          |
| `src/api/users/index.ts`       | `/api/users`                          |
| `src/api/users/[id].ts`        | `/api/users/:id`                      |
| `src/api/posts/[...slug].ts`   | `/api/posts/:slug+`                   |
| `src/api/(internal)/health.ts` | `/api/health`（`(group)` 不影响 URL） |
| `src/api/users/middleware.ts`  | 级联到 `/api/users/*`                 |

`/api` 前缀由 `app.route('/api', router)` 添加，不写在文件路径里。

### 2.2 模块导出协议

```ts
// 单 handler
export const GET = (c) => c.json({ ok: true })

// handler 数组（中间件 + 处理器）
export const POST = [
  zValidator('json', schema),
  (c) => c.json(c.req.valid('json'), 201),
]

// middleware.ts 默认导出
export default createMiddleware(async (c, next) => { await next() })

// 高级：默认导出 Hono 子 app（接管整棵子树，给 CopilotKit 用）
const sub = new Hono().get('/foo', ...).post('/bar', ...)
export default sub
```

### 2.3 路径转换（`core/router/path.ts`，纯函数）

规则：

- 去后缀 `.ts/.tsx`
- `/?index$` 移除
- `(group)/` 段移除
- `[...param]` → `:param+`
- `[param]` → `:param`

需配套单元测试覆盖：`index`、嵌套 `index`、`[id]`、`[...slug]`、`(group)`、混合。

### 2.4 排序（`scan.ts`）

静态路由必须先于动态路由注册：

- `/users/me` 在 `/users/[id]` 之前
- 实现：扫描后按"段数降序 + 字面段优先 + 字母序"排序

### 2.5 双模式 loader（`loader.ts`）

> ⚠️ 不能用 `import.meta.glob`：本项目 `server.ts` / `core/` 由 **Bun 直接执行 TS**，全程不经 Vite，glob 是 Vite 的编译期转换，运行时为 `undefined`。

```ts
import { pathToFileURL } from "node:url";

export function createModuleLoader(vite?: ViteDevServer) {
  if (vite) {
    return (abs: string) => vite.ssrLoadModule(abs); // dev：HMR
  }
  return (abs: string) => import(pathToFileURL(abs).href); // prod：Bun 原生
}
```

`scan.ts` 用 `node:fs/promises` 的 `readdir` 递归扫描，返回**绝对路径**，配 loader 直接 `import()`。Bun 的 fs + import 启动开销在毫秒级，无需 inline 优化。

### 2.6 Cascading middleware（`middleware.ts`）

`/api/users/[id].ts` 的执行链：

1. `src/api/middleware.ts`（如有）
2. `src/api/users/middleware.ts`（如有）
3. 路由自身 handlers

实现：从路由文件目录向上回溯到 `apiDir`，收集存在的 `middleware.ts`，反转顺序后 prepend。

### 2.7 装配（`createFsRouter`）

```ts
const app = new Hono();
for (const file of sortedFiles) {
  const mod = await load(file);
  if (mod.default instanceof Hono) {
    app.route(routeOf(file), mod.default); // 子 app
    continue;
  }
  const cascade = await collectCascade(file);
  for (const m of HTTP_METHODS) {
    const exp = mod[m];
    if (!exp) continue;
    const handlers = Array.isArray(exp) ? exp : [exp];
    app[m.toLowerCase()](routeOf(file), ...cascade, ...handlers);
  }
}
return app;
```

## 3. 前端：TanStack Router 集成

### 3.1 依赖

```jsonc
// dependencies
"@tanstack/react-router": "latest",
"@tanstack/react-router-devtools": "latest",
"@tanstack/react-devtools": "latest"
// devDependencies
"@tanstack/router-plugin": "latest",
"@tanstack/devtools-vite": "latest"
```

### 3.2 `vite.config.ts`

```ts
import { join, resolve } from "node:path";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const srcDir = resolve(__dirname, "./src");

export default defineConfig({
  plugins: [
    devtools({ removeDevtoolsOnBuild: true }),
    tanstackRouter({
      target: "react",
      autoCodeSplitting: true,
      routesDirectory: join(srcDir, "./routes"),
      generatedRouteTree: join(srcDir, "./routeTree.gen.ts"),
      quoteStyle: "single",
    }),
    react(), // 必须在 tanstackRouter 之后
  ],
  ssr: { noExternal: [/@copilotkit\/.*/] },
});
```

⚠️ 插件顺序：`tanstackRouter` **必须先于** `react()`。

### 3.3 路由文件示例

```tsx
// src/routes/__root.tsx
import { createRootRoute, Outlet } from "@tanstack/react-router";

export const Route = createRootRoute({
  component: () => (
    <>
      <nav>...</nav>
      <Outlet />
    </>
  ),
});
```

```tsx
// src/routes/index.tsx
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({ component: Home });
function Home() {
  return <h1>Home</h1>;
}
```

### 3.4 `entry-client.tsx`

```tsx
import { TanStackDevtools } from "@tanstack/react-devtools";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { StrictMode } from "react";
import { hydrateRoot } from "react-dom/client";
import { routeTree } from "./routeTree.gen";
import "./index.css";

const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

hydrateRoot(
  document.getElementById("root")!,
  <StrictMode>
    <RouterProvider router={router} />
    {import.meta.env.DEV && (
      <TanStackDevtools
        plugins={[
          {
            name: "TanStack Router",
            render: <TanStackRouterDevtoolsPanel router={router} />,
          },
        ]}
      />
    )}
  </StrictMode>,
);
```

### 3.5 `entry-server.tsx`（SSR）

```tsx
import type { RenderToPipeableStreamOptions } from "react-dom/server";
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { StrictMode } from "react";
import { renderToPipeableStream } from "react-dom/server";
import { routeTree } from "./routeTree.gen";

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
```

### 3.6 `.vscode/settings.json`

```json
{
  "files.readonlyInclude": { "**/routeTree.gen.ts": true },
  "files.watcherExclude": { "**/routeTree.gen.ts": true },
  "search.exclude": { "**/routeTree.gen.ts": true }
}
```

## 4. `server.ts` 精简

```ts
// server.ts —— 入口，仅负责启动
import http from "node:http";
import path from "node:path";
import { getRequestListener, serve } from "@hono/node-server";
import { createServer } from "./core/server";

const isProduction = process.env.NODE_ENV === "production";

const { app, vite } = await createServer({
  apiDir: path.join(process.cwd(), "src/api"),
  apiPrefix: "/api",
  isProduction,
  ssr: { entry: "/src/entry-server.tsx", template: "./index.html" },
});

const port = Number(process.env.PORT ?? 5173);
if (isProduction) {
  serve({ fetch: app.fetch, port });
} else {
  const honoListener = getRequestListener(app.fetch);
  const server = http.createServer((req, res) => {
    vite!.middlewares(req, res, () => honoListener(req, res));
  });
  server.listen(port);
}
console.log(`▶ http://localhost:${port}`);
```

`core/server.ts` 负责：环境分支、fs router 装配、SSR fallback、`logger`/`onError`/`notFound` 兜底；dev 模式下 Vite middleware 在外层 `http.createServer` 分流，不进入 Hono 中间件链。

## 5. 生产稳定性保障

- **Bun 原生加载**：server/core 不经过 Vite transform，统一 `readdir + import(pathToFileURL(abs).href)`，避免 `import.meta.glob` 运行时失效
- **dev/prod 一致协议**：两端都读同一份 `src/api` 文件树，dev 仅在 loader 层切到 `vite.ssrLoadModule`
- **路由排序单测**：`path.ts` + `scan.ts` 全用纯函数，覆盖所有 Next.js 风格用例
- **prod 烟测脚本**：build 后跑一遍 `app.request('/api/...')` 遍历所有路由，断言无 500
- **Node 外层分流**：dev 中 Vite 与 Hono 在 `http.createServer` 分流，避免 Hono finalized / headersSent 冲突
- **HMR 预期**：路由文件内容改动可即时生效；新增/删除路由文件需重启（后续可加 chokidar 自动重建）

## 6. 顺手修复

- 删除死文件 `src/entry.tsx`
- `src/api/users/index.ts` 与 `[id].ts` 共用同一份 store：抽 `src/api/users/_store.ts`（下划线开头约定为非路由文件，scan 时排除）

## 7. 实施顺序

1. 装 TanStack Router 依赖、写 `vite.config.ts` 与 `.vscode/settings.json`
2. 实现 `core/router/`（path → scan → loader → middleware → index）+ 单元测试
3. 实现 `core/ssr/`，并在 `server.ts` 外层 Node HTTP 层做 Vite 分流
4. 实现 `core/server.ts` 工厂；新 `server.ts` 替换旧文件
5. 迁移现有 API 文件到新协议；删除 `core/api-loader.ts`
6. 新建 `src/routes/__root.tsx` + `index.tsx`，改造 `entry-client/server.tsx`
7. 删除 `src/entry.tsx`、修复 users store
8. prod 烟测：`bun run build && bun run preview`，遍历路由

## 8. 待定 / 下一轮

- CopilotKit sub-app 落到新协议下（用 `default export` Hono 子 app 形式）
- env 集中校验（zod）
- 全局中间件（`secureHeaders`、`requestId`、`cors`）
- API 类型对客户端导出（Hono RPC `hc<AppType>`）
