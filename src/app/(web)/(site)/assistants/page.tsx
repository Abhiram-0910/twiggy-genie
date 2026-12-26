import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AssistantsClient } from '@/components/site/AssistantsClient';
import { publishedTools } from '@/contract';
import { readClientStatuses } from '@/content/site/client-status';
import { getHomeData } from '@/content/site/home';

export const metadata: Metadata = {
  title: 'Connect an assistant',
  description: 'Copy Twiggy’s MCP server address, mint a bearer token, and connect Claude, Claude Code, Cursor, VS Code, Gemini CLI, or MCP Inspector.',
};

export default function AssistantsPage() {
  const toolCount = publishedTools().length;
  const { firstTry } = getHomeData();
  const clientStatus = readClientStatuses();
  return (
    <>
      <section className="site-wrap site-page-tight">
        <div className="site-page-head">
          <h1 className="big">Connect an assistant</h1>
          <p className="site-lead">
            Twiggy exposes {toolCount} MCP tools over Streamable HTTP at <code>/mcp</code>. Copy the server address, generate a bearer token, and connect your client.
          </p>
        </div>
      </section>
      <Suspense fallback={<div className="site-wrap site-page"><p className="soft">Loading assistant setup…</p></div>}>
        <AssistantsClient
          defaultOrigin="https://twiggy-genie-abhiram.vercel.app"
          toolCount={toolCount}
          firstTry={firstTry}
          clientStatus={clientStatus}
        />
      </Suspense>
    </>
  );
}
