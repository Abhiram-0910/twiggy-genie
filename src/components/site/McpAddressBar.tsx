'use client';

import { useSyncExternalStore } from 'react';
import { CopyButton } from './CopyButton';

const noopSubscribe = () => () => {};

export function McpAddressBar({ defaultOrigin }: { defaultOrigin: string }) {
  const origin = useSyncExternalStore(noopSubscribe, () => window.location.origin, () => defaultOrigin);
  const mcpUrl = `${origin}/mcp`;

  return (
    <div className="code">
      <code>{mcpUrl}</code>
      <CopyButton text={mcpUrl} what="MCP server URL" />
    </div>
  );
}
