import {
  CopilotKitProvider,
  CopilotSidebar,
  useConfigureSuggestions,
  useFrontendTool,
} from '@copilotkit/react-core/v2';
import { z } from 'zod';
import { COPILOTKIT_AGENT_ID } from './api/copilotkit/config';
import '@copilotkit/react-core/v2/styles.css';

function ChatUI() {
  useConfigureSuggestions({
    suggestions: [
      {
        title: '上传参考图',
        message: '我需要上传图片，请调用collectImageGenerationInput工具',
      },
      { title: '生成图片', message: '帮我生成一张图片' },
    ],
    available: 'always',
  });

  useFrontendTool({
    name: 'toggleTheme',
    description: '切换主题',
    parameters: z.object({}),
    handler: async () => {
      document.documentElement.classList.toggle('dark');
    },
  });

  return (
    <CopilotSidebar
      agentId={COPILOTKIT_AGENT_ID}
      defaultOpen
      threadId="ce3373e1-c773-42f2-99f4-b9fd60f6d163"
      labels={{
        modalHeaderTitle: 'AG-UI Assistant',
        chatInputPlaceholder: '输入消息...',
        welcomeMessageText: '你好！我是你的 AI 助手。',
      }}
    />
  );
}

export default function ChatApp({ children }: { children: React.ReactNode }) {
  return (
    <CopilotKitProvider runtimeUrl="/api/copilotkit">
      {children}
      <ChatUI />
    </CopilotKitProvider>
  );
}
