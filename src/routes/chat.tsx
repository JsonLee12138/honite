import { createFileRoute } from '@tanstack/react-router';
import ChatApp from '../ChatApp';

export const Route = createFileRoute('/chat')({
  component: Chat,
});

function Chat() {
  return (
    <ChatApp>
      <div />
    </ChatApp>
  );
}
