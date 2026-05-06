# Honite

基于 **Bun + [Hono](https://hono.dev/) + [Vite](https://vite.dev/)** 的全栈 SSR 模板，开箱即用的文件系统路由、服务端渲染与 [CopilotKit](https://copilotkit.ai/) AI 助手集成。

## 技术栈

- **前端**: React 19、TanStack Router（文件路由 + 自动代码分割）
- **构建工具**: Vite 8、TypeScript 6
- **服务端**: Hono、Bun（开发运行时）、SSR
- **AI**: CopilotKit（AG-UI 协议）、LangGraph Agent、MCP Apps
- **工程化**: ESLint（@antfu/eslint-config）、Husky、Commitlint、cz-git、Vitest

## 项目结构

```
├── core/                   # 服务端核心模块
│   ├── router/             # 文件系统路由（自动扫描 src/api）
│   ├── ssr/                # SSR 渲染处理器
│   └── server.ts           # Hono 应用工厂
├── src/
│   ├── api/
│   │   ├── copilotkit/     # CopilotKit Runtime 端点（/api/copilotkit）
│   │   │   ├── agent.ts    # LangGraph Agent 配置
│   │   │   ├── config.ts   # Agent ID 常量
│   │   │   └── index.ts    # Hono Handler + MCP Apps
│   │   ├── hello.ts        # /api/hello
│   │   └── users/          # /api/users
│   ├── routes/             # TanStack Router 页面路由
│   │   ├── index.tsx       # / 首页
│   │   ├── chat.tsx        # /chat 专属对话页
│   │   └── about.tsx       # /about
│   ├── ChatApp.tsx         # CopilotKit Provider + Sidebar UI
│   └── App.tsx             # 首页应用内容
├── server.ts               # 服务器入口
└── vite.config.ts
```

## 快速开始

### 前置依赖

- [Bun](https://bun.sh/) >= 1.x
- 或 Node.js >= 20（使用 pnpm）

### 安装

```bash
pnpm install
# 或
bun install
```

### 环境变量

在项目根目录创建 `.env` 文件：

```env
# LangGraph 部署地址（默认: http://localhost:8123）
LANGGRAPH_DEPLOYMENT_URL=http://localhost:8123

# LangSmith API Key（可选，用于链路追踪）
LANGSMITH_API_KEY=your_langsmith_api_key

# MCP Server URL（默认: https://mcp.excalidraw.com）
MCP_SERVER_URL=https://mcp.excalidraw.com

# 服务端口（默认: 5173）
PORT=5173
```

### 启动开发服务器

```bash
pnpm dev
# 或
bun run dev
```

访问 [http://localhost:5173](http://localhost:5173)

### 构建生产版本

```bash
pnpm build
```

构建产物输出至 `dist/client`（客户端）和 `dist/server`（SSR）。

### 预览生产构建

```bash
pnpm preview
```

## 功能说明

### AI 助手（CopilotKit + AG-UI）

- 所有页面右侧内嵌 `CopilotSidebar`，通过 `/api/copilotkit` 与后端 Runtime 通信
- 后端连接 LangGraph 部署的 `image_agent`，支持图片生成对话流程
- 内置 Frontend Tool：`toggleTheme`（AI 可调用切换深色/浅色主题）
- 预置快捷建议：上传参考图、生成图片

### MCP Apps 集成

Runtime 默认连接 `https://mcp.excalidraw.com` 作为示例 MCP Server，可通过 `MCP_SERVER_URL` 环境变量替换。

### SSR

服务端渲染通过 `core/ssr` 实现，注意 React Suspense 在当前 SSR 模板下仅在服务端完全 resolve 后才进行 hydration。

### 文件系统 API 路由

`core/router` 自动扫描 `src/api` 目录，将文件映射为 Hono 路由，挂载于 `/api` 前缀下。

## 开发规范

```bash
# 提交代码（commitizen 交互式）
pnpm cz

# Lint 检查
pnpm lint

# Lint 自动修复
pnpm lint:fix
```

提交消息遵循 [Conventional Commits](https://www.conventionalcommits.org/) 规范，由 commitlint + husky 在 git hook 中强制校验。

## 测试

```bash
pnpm vitest
```
