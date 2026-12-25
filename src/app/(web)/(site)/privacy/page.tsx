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
import { ISSUES_URL } from '@/content/site/docs';

export const metadata: Metadata = {
  title: 'Privacy',
  description: 'Short summary and full code-grounded details on what Twiggy stores, who receives data (Vercel, Neon, AI providers, Google Live voice), browser storage, and key revocation.',
};

export default function PrivacyPage() {
  return (
    <section className="site-wrap site-page">
      <div className="site-page-head">
        <h1 className="big">Privacy</h1>
        <p className="site-lead">
          Version 2.0 · Effective 25 December 2026. Every statement below comes directly from this codebase.
        </p>
      </div>

      <div className="site-prose">
        <h2>The short version</h2>
        <ul>
          <li>Twiggy is a demonstration run by one person, Abhiram, for India AI Open. No real food is delivered and no money is taken.</li>
          <li>Do not enter private addresses, payment card details, or passwords you use elsewhere.</li>
          <li>Accounts store your name, email, password hash, food rules, optional coordinates, carts, chats, and simulated orders.</li>
          <li>Bearer tokens and confirmation ids are stored only as SHA-256 hashes; test-token rate limits store an HMAC-SHA-256 hash of the caller IP.</li>
          <li>Restaurant descriptions never leave the server to an AI model, and group friends&apos; names are replaced with <code>Friend 1</code>, <code>Friend 2</code> before a model sees them.</li>
          <li>Typed web chat sends your message and active food rules to AICredits (<code>anthropic/claude-haiku-5.5</code>), with Google Gemini (<code>gemini-3.5-flash-lite</code>) as fallback outside the EEA, UK, and Switzerland.</li>
          <li>Live voice streams microphone audio straight from your browser to Google (<code>gemini-4-live</code>); on Google&apos;s free tier, inputs may be used to improve Google products and read by people.</li>
          <li>You can revoke API keys any time on <Link href="/profile">Profile</Link>. What this code does <b>not</b> do: there is no automatic purge job and no account-deletion endpoint.</li>
        </ul>

        <h2>Who runs this</h2>
        <p>
          Twiggy Genie is built and operated by one individual, Abhiram, as an India AI Open competition project. No private email address is published; once the repository is public, privacy questions or bug reports can be posted on <a href={ISSUES_URL} target="_blank" rel="noreferrer">GitHub issues<span className="vh"> (opens in new tab)</span><span className="site-ext" aria-hidden="true">↗</span></a>.
        </p>

        <h2>What we store and why</h2>
        <ul>
          <li><b>Accounts and login rate limits (<code>user</code>, <code>session</code>, Better Auth tables):</b> stores your name, email, password hash, session record, and failed sign-in counters (3 tries per 10 seconds per email).</li>
          <li><b>Food profile (<code>profile</code>):</b> stores your city, diet, labelled allergens, unlabelled allergies, optional budget, and optional address text and coordinates so every search, cart add, and order check runs in server code.</li>
          <li><b>Bearer tokens (<code>api_token</code>):</b> stores only the SHA-256 hash of each bearer token and its expiry timestamp. Calls to <code>POST /api/eval/token</code> also store an HMAC-SHA-256 hash of the caller&apos;s IP address in <code>made_from</code> to enforce {TEST_TOKENS_PER_WINDOW} tokens per {TEST_TOKEN_WINDOW_MINUTES} minutes.</li>
          <li><b>Carts, confirmations, and simulated orders (<code>cart</code>, <code>cart_item</code>, <code>confirmation</code>, <code>order</code>):</b> stores cart version, conversation-level <code>asked_for</code> rules, hashed confirmation ids with their cart fingerprint, frozen receipt JSON, and placed/cancelled timestamps.</li>
          <li><b>Group orders (<code>group_cart</code>, <code>group_friend</code>, <code>group_item</code>):</b> stores a SHA-256 hash of the invite link, plus each joining friend&apos;s name, diet, labelled allergens, unlabelled allergies, and chosen items.</li>
          <li><b>Web chats and usage (<code>chat</code>, <code>chat_usage</code>):</b> keeps conversation messages and receipt state on the server so a browser cannot forge an approval, and counts per-message tokens, cost, and timing to enforce {CHAT_MESSAGES_PER_DAY} messages per 24 hours.</li>
          <li><b>Kept out of server logs and model prompts:</b> home wishes (<code>/order#wish=...</code>) and group invite links (<code>/group#...</code>) sit in the URL hash fragment, which browsers do not send to the server. Restaurant descriptions are dropped by <code>toRestaurantCard()</code>, and friend names and unlabelled allergies stay out of AI prompts.</li>
        </ul>
      </div>

      <div className="site-stack">
        <h2>Who else gets data</h2>
        <div className="docs-table-wrap">
          <table className="site-table">
            <thead>
              <tr>
                <th scope="col">Provider</th>
                <th scope="col">When</th>
                <th scope="col">Data sent</th>
                <th scope="col">Purpose</th>
                <th scope="col">Place</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><b>Vercel</b></td>
                <td>Every visit to the hosted site</td>
                <td>HTTP requests, IP/country headers (<code>x-vercel-ip-country</code>), responses</td>
                <td>Web and serverless API hosting (<code>vercel.json</code>)</td>
                <td>Singapore (<code>sin1</code>)</td>
              </tr>
              <tr>
                <td><b>Neon</b></td>
                <td>Every database read/write on the hosted site</td>
                <td>Account, profile, token hashes, carts, chats, orders, group orders</td>
                <td>Managed PostgreSQL storage (local runs use in-memory PGlite instead)</td>
                <td>Singapore</td>
              </tr>
              <tr>
                <td><b>AICredits</b></td>
                <td>Typed web chat (<code>anthropic/claude-haiku-5.5</code>)</td>
                <td>Chat messages, active food rules, tool calls/results (no address, descriptions, or friend names)</td>
                <td>Primary LLM inference via <code>api.aicredits.in/v1</code></td>
                <td>AICredits / upstream Anthropic</td>
              </tr>
              <tr>
                <td><b>Google (Gemini API — text)</b></td>
                <td>Typed chat fallback (<code>gemini-3.5-flash-lite</code>) or browser-mic cleaning</td>
                <td>Message or transcript and active food rules (blocked on Vercel in EEA, UK, and Switzerland)</td>
                <td>Fallback LLM inference and speech-transcript cleaning</td>
                <td>Google</td>
              </tr>
              <tr>
                <td><b>Google (Gemini Live API — voice)</b></td>
                <td>Live voice sessions (<code>gemini-4-live</code>)</td>
                <td>Direct browser microphone audio, up to 100 dish &amp; city kitchen names, Genie&apos;s spoken answers</td>
                <td>Real-time speech recognition and spoken replies (blocked on Vercel in EEA, UK, and Switzerland)</td>
                <td>Google</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="site-prose">
        <h2>How long data stays</h2>
        <ul>
          <li><b>API bearer tokens:</b> expire on <code>{TEST_TOKEN_LIFETIME_END}</code>, or immediately when revoked. Internal per-message tokens (<code>withShortToken</code>) expire after 2 minutes and are deleted as soon as the reply finishes.</li>
          <li><b>Confirmation ids:</b> expire after {CONFIRMATION_MINUTES} minutes.</li>
          <li><b>Group invite links:</b> expire after {GROUP_HOURS} hours, or immediately when the host ends the group or places the order.</li>
          <li><b>Chat usage window:</b> <code>chat_usage</code> rows enforce a rolling 24-hour cap of {CHAT_MESSAGES_PER_DAY} messages per user.</li>
          <li><b>What is not purged automatically:</b> <code>user</code>, <code>profile</code>, <code>chat</code>, <code>chat_usage</code>, and <code>order</code> tables have no automatic purge job or retention timer in this codebase. Local PGlite runs clear when the process stops.</li>
        </ul>

        <h2>Cookies and browser storage</h2>
        <ul>
          <li><b>Authentication cookie:</b> Better Auth sets a session cookie when you sign up or log in so API requests recognise your account. Twiggy sets no advertising or analytics cookies.</li>
          <li><b><code>localStorage</code>:</b> <code>twiggy_guest_token</code> holds a guest session bearer token until you click <b>Forget me here</b> on <Link href="/profile">Profile</Link> or sign in/sign up.</li>
          <li><b><code>sessionStorage</code>:</b> <code>twiggy_host_group_link</code> (host group invite link), <code>twiggy_group_friend_key</code> (friend group session key), and <code>twiggy_pending_prompt</code> / <code>twiggy_pending_spoken</code> (handoff before <code>/order</code> loads).</li>
        </ul>

        <h2>Voice</h2>
        <ul>
          <li><b>What goes to Google:</b> when live voice is active, your browser opens a direct WebSocket to Google (<code>gemini-4-live</code>) with a 15-minute single-session token from <code>POST /api/voice/session</code>. Audio streams straight from your browser to Google; Twiggy never receives or stores audio recordings. Google also receives up to 100 dish names and city restaurant names for recognition accuracy, plus Genie&apos;s spoken answer text — never your account id, address, or restaurant descriptions.</li>
          <li><b>Free-tier terms:</b> per Google&apos;s Gemini API Terms, free-tier inputs may be used to improve Google&apos;s products and may be read by human reviewers. Do not speak private personal details.</li>
          <li><b>Region block &amp; browser fallback:</b> on Vercel, requests from the EEA, UK, or Switzerland (<code>x-vercel-ip-country</code>) cannot start live voice or free-tier Google cleaning. When live voice hits limits (12 sessions/user/hour, 40/IP/hour, or Google&apos;s 5 concurrent sessions) or is unavailable, browser speech recognition runs locally inside your browser when supported.</li>
        </ul>

        <h2>Your choices and how to end a key</h2>
        <ul>
          <li><b>Revoke MCP / guest keys:</b> signed-in users can open <Link href="/profile">Profile</Link> and press <b>End all keys</b> (<code>DELETE /api/tokens</code>) to delete every <code>api_token</code> row for their account right away. Guests can press <b>Forget me here</b> to clear <code>twiggy_guest_token</code> from browser storage, or send <code>DELETE /api/tokens</code> with their bearer token.</li>
          <li><b>What the code does not do:</b> Better Auth&apos;s account-deletion, email-change, and password-reset routes are disabled (returning <code>404</code>) in <code>src/server/auth.ts</code> so shared demo accounts cannot be deleted or hijacked by other visitors. There is no self-serve account-deletion button or automated export endpoint.</li>
        </ul>

        <h2>Changes, date, and version</h2>
        <ul>
          <li><b>Current version:</b> Version 2.0, updated 25 December 2026 (adds the short summary, third-party data table, browser storage keys, and live voice disclosures).</li>
          <li><b>Prior version:</b> Version 1.0, published 25 December 2026. Updates are recorded on <Link href="/changelog">Changelog</Link>.</li>
        </ul>
      </div>

      <div className="site-actions">
        <Link className="btn" href="/terms">Terms</Link>
        <Link className="btn" href="/licence">Licence</Link>
        <Link className="btn" href="/safety">Safety in code</Link>
      </div>
    </section>
  );
}
