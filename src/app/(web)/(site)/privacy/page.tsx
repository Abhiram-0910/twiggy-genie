import type { Metadata } from 'next';
import Link from 'next/link';
import {
  CHAT_MESSAGES_PER_DAY,
  CONFIRMATION_MINUTES,
  GROUP_HOURS,
  TEST_TOKEN_LIFETIME_END,
  TEST_TOKEN_WINDOW_MINUTES,
  TEST_TOKENS_PER_WINDOW,
} from '@/contract/policy';

export const metadata: Metadata = {
  title: 'Privacy',
  description: 'What Twiggy stores, where it runs (Vercel and Neon in Singapore, named AI providers), retention in code, and how to revoke tokens.',
};

export default function PrivacyPage() {
  return (
    <section className="site-wrap site-page">
      <div className="site-page-head">
        <h1 className="big">Privacy</h1>
        <p className="site-lead">
          What this codebase stores, where requests go, how long records stay as written in code, and how to end a token.
        </p>
      </div>

      <div className="site-prose">
        <h2>What is stored</h2>
        <ul>
          <li><b>Accounts and sessions:</b> Better Auth stores your name, email, password hash, session records, and database-backed rate-limit counters.</li>
          <li><b>Food profile:</b> Your city, diet, labelled allergens, unlabelled allergies, optional budget, and optional address text and coordinates.</li>
          <li><b>Bearer tokens:</b> The <code>api_token</code> table stores only the SHA-256 hash of each bearer token and its expiry timestamp. Calls to <code>POST /api/eval/token</code> also store an HMAC-SHA-256 hash of the caller&apos;s IP address in <code>made_from</code> to limit creation to {TEST_TOKENS_PER_WINDOW} tokens per {TEST_TOKEN_WINDOW_MINUTES} minutes.</li>
          <li><b>Carts, chats, confirmations, and orders:</b> Your cart version, conversation-level rules, chat message history, daily token/cost usage rows (<code>chat_usage</code>), hashed confirmation ids, and placed order receipts stay in the database.</li>
          <li><b>Group orders:</b> A hashed invite link, plus each joining friend&apos;s name, diet, allergens, unlabelled allergies, and items.</li>
          <li><b>Kept out of server logs and model prompts:</b> Home-page wishes (<code>/order#wish=...</code>) and group invite tokens (<code>/group#...</code>) travel in the URL hash fragment, which browsers do not send to the server. Restaurant descriptions never leave the server to a model, and friend names and unlabelled allergies are replaced with labels like <code>Friend 1</code> before reaching a model.</li>
        </ul>

        <h2>Where it runs and AI providers</h2>
        <ul>
          <li><b>Hosting and database:</b> The live app runs on Vercel in Singapore (<code>sin1</code> in <code>vercel.json</code>) and stores data in Postgres on Neon in Singapore. Local runs use in-memory PGlite and forget everything when the server stops.</li>
          <li><b>Model providers:</b> When configured for web chat, messages and active food rules (without address, descriptions, or friend names) are sent to <b>AICredits</b> (<code>https://api.aicredits.in/v1</code>, model <code>anthropic/claude-haiku-5.5</code>) with <b>Google Gemini</b> (<code>https://generativelanguage.googleapis.com/v1beta/openai</code>, model <code>gemini-3.5-flash-lite</code>) as fallback. Google&apos;s free tier states that free-tier inputs may be used to improve Google products, so do not enter real personal data.</li>
          <li><b>Voice in browser:</b> When used, browser speech recognition and speech synthesis run in your browser; no audio reaches Twiggy&apos;s server.</li>
        </ul>

        <h2>How long data stays (as written in code)</h2>
        <ul>
          <li>API bearer tokens expire on <code>{TEST_TOKEN_LIFETIME_END}</code>. Genie&apos;s internal per-message tokens expire after 2 minutes and are deleted right after the answer finishes.</li>
          <li>Confirmation ids expire after {CONFIRMATION_MINUTES} minutes. Group links expire after {GROUP_HOURS} hours, or immediately when the host ends the group or places the order.</li>
          <li><code>chat_usage</code> enforces a rolling 24-hour cap of {CHAT_MESSAGES_PER_DAY} messages per user.</li>
          <li>The <code>user</code>, <code>profile</code>, <code>chat</code>, and <code>order</code> tables have no automatic purge job in this codebase, and Better Auth account-deletion routes are closed in <code>src/server/auth.ts</code>.</li>
        </ul>

        <h2>How to end a token</h2>
        <ul>
          <li>Signed-in users can open <Link href="/profile">Profile</Link> and press <b>End all keys</b> (<code>DELETE /api/tokens</code>), which deletes every <code>api_token</code> row for that account immediately.</li>
          <li>Guests can press <b>Forget me here</b> on <Link href="/profile">Profile</Link> to clear <code>twiggy_guest_token</code> from browser storage, or send <code>DELETE /api/tokens</code> with their bearer token to delete the token row on the server.</li>
        </ul>
      </div>
    </section>
  );
}
