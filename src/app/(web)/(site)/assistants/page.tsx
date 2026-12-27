import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AssistantsClient } from '@/components/site/AssistantsClient';
import { publishedTools } from '@/contract';
import { readClientStatuses } from '@/content/site/client-status';
import { getHomeData } from '@/content/site/home';

export const metadata: Metadata = {
  title: 'Connect an assistant',
  description: 'Copy Twiggy’s /mcp server address, sign in from Claude or ChatGPT, or use a bearer key for Claude Code, Cursor, VS Code, Gemini CLI, or MCP Inspector.',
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
            Order from Claude, ChatGPT, or any MCP client with your diet, allergies, budget, and confirmation checks enforced in code across all {toolCount} tools.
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
