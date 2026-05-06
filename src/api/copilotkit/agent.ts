import { LangGraphAgent } from '@copilotkit/runtime/langgraph';
import { COPILOTKIT_AGENT_ID, IMAGE_GRAPH_ID } from './config';

export { COPILOTKIT_AGENT_ID, IMAGE_GRAPH_ID };

export function buildImageAgent() {
  return new LangGraphAgent({
    deploymentUrl:
      process.env.LANGGRAPH_DEPLOYMENT_URL || 'http://localhost:8123',
    graphId: IMAGE_GRAPH_ID,
    langsmithApiKey: process.env.LANGSMITH_API_KEY || '',
  });
}

export function buildCopilotAgents() {
  return {
    [COPILOTKIT_AGENT_ID]: buildImageAgent(),
  };
}
