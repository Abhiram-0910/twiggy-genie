import type { Metadata } from 'next';
import Link from 'next/link';
import { AssistantsClient } from '@/components/site/AssistantsClient';
import { publishedTools } from '@/contract';

export const metadata: Metadata = {
  title: 'Connect an assistant',
  description: 'Get a Twiggy MCP bearer token in one click and connect Claude, Cursor, VS Code, or MCP Inspector over Streamable HTTP.',
};

export default function AssistantsPage() {
  const toolCount = publishedTools().length;
  return (
    <>
      <section className="site-wrap site-page-tight">
        <div className="site-page-head">
          <h1 className="big">Connect in one minute</h1>
          <p className="site-lead">
            Twiggy exposes {toolCount} typed MCP tools over Streamable HTTP at <code>/mcp</code>. Mint a guest token below, pick your client, and every call enforces your diet, allergies, budget, and confirmation checks on the server.
          </p>
          <div className="site-actions">
            <Link className="btn" href="/docs/tools">Browse the {toolCount} tool schemas</Link>
            <Link className="btn" href="/docs/errors">Error codes</Link>
          </div>
        </div>
      </section>
      <AssistantsClient defaultOrigin="https://twiggy-genie-abhiram.vercel.app" />
    </>
  );
}
