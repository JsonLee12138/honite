import { CopilotRuntime } from '@copilotkit/runtime'
import { createCopilotHonoHandler } from '@copilotkit/runtime/v2/hono'
import { buildCopilotAgents } from './agent'

// CopilotKit runtime (AG-UI protocol)
const copilotRuntime = new CopilotRuntime({
  agents: buildCopilotAgents(),
  a2ui: { injectA2UITool: true },
  mcpApps: {
    servers: [
      {
        type: 'http',
        url: process.env.MCP_SERVER_URL || 'https://mcp.excalidraw.com',
        serverId: 'example_mcp_app',
      },
    ],
  },
})

export default createCopilotHonoHandler({
  runtime: copilotRuntime.instance,
  basePath: '/api/copilotkit',
})
