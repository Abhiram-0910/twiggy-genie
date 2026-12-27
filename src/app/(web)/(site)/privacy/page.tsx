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
  description: 'What Twiggy stores, who receives data (Vercel, Neon, AI providers, Google Live voice, Gmail SMTP when enabled), browser storage, and key revocation.',
};

export default function PrivacyPage() {
  return (
    <section className="site-wrap site-page">
      <div className="site-page-head">
        <h1 className="big">Privacy</h1>
        <p className="site-lead">
          Updated 26 December 2026. Covers the Twiggy web site, <code>/order</code> chat, <code>/mcp</code> server, live voice, and password-reset mail when switched on.
        </p>
      </div>

      <div className="site-prose">
        <h2>The short version</h2>
        <ul>
          <li>Twiggy is a demonstration built and run by one person, Abhiram, for India AI Open. No real food is delivered and no money is taken.</li>
          <li>Do not enter private addresses, payment card details, or passwords you use elsewhere.</li>
          <li>Accounts store your name, email, password hash, language choice, food rules, optional coordinates, carts, chats, and simulated orders.</li>
          <li>Bearer tokens and confirmation ids are stored only as SHA-256 hashes; test-token rate limits store an HMAC-SHA-256 hash of the caller IP. When password-reset mail is switched on, keyed HMAC-SHA-256 hashes of the email address and caller IP are kept for at least 24 hours, and longer until another reset request clears them (see below).</li>
          <li>When you connect an assistant by signing in, we store the name and addresses that the assistant gave us, your permission, and hashes of its access and refresh tokens. The assistant never gets your password or email address.</li>
          <li>Restaurant descriptions never leave the server to an AI model, and group friends&apos; names are replaced with <code>Friend 1</code>, <code>Friend 2</code> before a model sees them.</li>
          <li>Web chat (both typed messages and spoken wishes forwarded by Genie) sends your message and active food rules to AICredits (<code>anthropic/claude-haiku-5.5</code>), with Google Gemini (<code>gemini-3.5-flash-lite</code>) as fallback outside the EEA, UK, and Switzerland.</li>
          <li>Live sound goes from your browser straight to Google (<code>gemini-4-live</code>); on Google&apos;s free tier, inputs may be used to improve Google products and read by people.</li>
          <li>The map of an order comes from OpenFreeMap: your browser asks that service for the map around the kitchen and the delivery point. <a href="https://openfreemap.org/privacy/" target="_blank" rel="noreferrer">Its privacy policy<span className="vh"> (opens in new tab)</span></a>.</li>
          <li>You can end API keys one by one on <Link href="/profile">Profile</Link> (and <b>End all keys</b> appears when two or more keys exist). There is no automatic purge job for accounts or chats and no account-deletion endpoint.</li>
        </ul>

        <h2>Who runs this</h2>
        <p>
          Twiggy Genie is built and run by one individual, Abhiram, as an India AI Open competition project. No private email address is published. Post privacy questions and bug reports on <a href={ISSUES_URL} target="_blank" rel="noreferrer">GitHub issues<span className="vh"> (opens in new tab)</span></a>.
        </p>

        <h2>What we store and why</h2>
        <ul>
          <li><b>Accounts and rate limits (<code>user</code>, <code>session</code>, Better Auth tables):</b> stores your name, email, password hash, chosen answer language (<code>language</code>), session records, and database-backed rate-limit counters counted per IP address and auth route (excluding <code>/get-session</code>).</li>
          <li><b>Password-reset mail counters (<code>sent_mail</code>, only while mail is switched on):</b> when <code>MAIL_USER</code>, <code>MAIL_APP_PASSWORD</code>, and the site origin are set, reset requests store keyed HMAC-SHA-256 hashes of the recipient email (<code>to_hash</code>) and caller IP (<code>made_from</code>) to enforce 3 mails/hour per address, 5/hour per visitor IP, and 100/hour site-wide.</li>
          <li><b>Food profile (<code>profile</code>):</b> stores your city, diet, labelled allergens, unlabelled allergies, optional budget, and optional address text and coordinates so search, cart, and order checks run in server code.</li>
          <li><b>Bearer tokens (<code>api_token</code>):</b> stores only the SHA-256 hash of each bearer token and its expiry timestamp (no <code>last_used</code> field is stored). Calls to <code>POST /api/eval/token</code> also store an HMAC-SHA-256 hash of the caller&apos;s IP address in <code>made_from</code> to enforce {TEST_TOKENS_PER_WINDOW} tokens per {TEST_TOKEN_WINDOW_MINUTES} minutes.</li>
          <li><b>Carts, confirmations, and simulated orders (<code>cart</code>, <code>cart_item</code>, <code>confirmation</code>, <code>order</code>):</b> stores cart version, conversation-level <code>asked_for</code> rules and open questions, hashed confirmation ids with their cart fingerprint, frozen receipt JSON with the delivery point used for that order (your saved coordinates, or the middle of the city), and placed/cancelled timestamps.</li>
          <li><b>Group orders (<code>group_cart</code>, <code>group_friend</code>, <code>group_item</code>):</b> stores a SHA-256 hash of the invite link, plus each joining friend&apos;s name, diet, labelled allergens, unlabelled allergies, and chosen items.</li>
          <li><b>Web chats and usage (<code>chat</code>, <code>chat_usage</code>):</b> keeps conversation messages and receipt state on the server so a browser cannot forge an approval, and counts per-message tokens, cost, and timing to enforce {CHAT_MESSAGES_PER_DAY} messages per 24 hours.</li>
          <li><b>URL fragments and submitted wishes:</b> home wishes (<code>/order#wish=...</code>), group invite links (<code>/group#...</code>), and password-reset tokens (<code>/reset#token=...</code>) travel in the URL <code>#</code> fragment, so browsers do not send them on the initial HTTP request. Once you submit a wish on <code>/</code> or <code>/order</code> loads <code>#wish=...</code>, that wish text is sent to <code>/api/chat</code> and the selected LLM provider. Restaurant descriptions are dropped by <code>toRestaurantCard()</code>, and friend names and unlabelled allergies stay out of AI prompts.</li>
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
                <td>Account, profile, token hashes, carts, chats, orders, group orders, mail hashes</td>
                <td>Managed PostgreSQL storage (local runs use in-memory PGlite instead)</td>
                <td>Singapore</td>
              </tr>
              <tr>
                <td><b>AICredits</b></td>
                <td>Typed or voice-forwarded web chat (<code>anthropic/claude-haiku-5.5</code>)</td>
                <td>Chat messages, active food rules, tool calls/results (no descriptions or friend names, and no saved address). An address you give as &quot;change my address to ...&quot; is stored by our code and left out; one written in any other sentence is part of that message</td>
                <td>Primary LLM inference via <code>api.aicredits.in/v1</code></td>
                <td>AICredits / upstream Anthropic</td>
              </tr>
              <tr>
                <td><b>Google (Gemini API — text)</b></td>
                <td>Chat fallback (<code>gemini-3.5-flash-lite</code>) or browser-mic cleaning</td>
                <td>Chat message (with active rules) on fallback; speech transcript alone on <code>/api/voice/clean</code> (blocked on Vercel in EEA, UK, and Switzerland)</td>
                <td>Fallback LLM inference and speech-transcript cleaning</td>
                <td>Google</td>
              </tr>
              <tr>
                <td><b>Google (Gemini Live API — voice)</b></td>
                <td>Live voice sessions (<code>gemini-4-live</code>)</td>
                <td>Live sound straight from your browser, up to 100 dish &amp; city kitchen names, Genie&apos;s spoken answers</td>
                <td>Real-time speech recognition and spoken replies (blocked on Vercel in EEA, UK, and Switzerland)</td>
                <td>Google</td>
              </tr>
              <tr>
                <td><b>OpenFreeMap</b></td>
                <td>When you look at an order on its map (not with reduced motion, data saving, or without WebGL: then our own drawing appears)</td>
                <td>Your browser asks for map pieces directly, so the service sees your IP address, this site as the referrer, and which map area is shown: the kitchen and the delivery point. No account, name, dish or order number</td>
                <td>Map tiles and letters from <code>tiles.openfreemap.org</code>, data from OpenStreetMap.</td>
                <td>Germany and Finland, delivered through Cloudflare</td>
              </tr>
              <tr>
                <td><b>Gmail (Google SMTP)</b></td>
                <td>Password-reset requests, only while mail is switched on</td>
                <td>Recipient email address and a 30-minute reset link (<code>#token=...</code>)</td>
                <td>Send forgotten-password recovery email via <code>smtp.gmail.com:465</code></td>
                <td>Google</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="site-prose">
        <h2>How long data stays</h2>
        <ul>
          <li><b>API bearer tokens:</b> expire on <code>{TEST_TOKEN_LIFETIME_END}</code>, or immediately when ended. Internal per-message tokens (<code>withShortToken</code>) expire after 2 minutes and are deleted as soon as the reply finishes.</li>
          <li><b>Confirmation ids:</b> expire after {CONFIRMATION_MINUTES} minutes.</li>
          <li><b>Password-reset links &amp; mail hashes:</b> reset tokens expire after 30 minutes (or on password reset); keyed hashes of the mail address and caller IP in <code>sent_mail</code> are not deleted by a clock. Cleanup runs only when the next password-reset request for an existing account comes in, and then removes every hash older than 24 hours. If no such request comes, they stay.</li>
          <li><b>Group invite links:</b> expire after {GROUP_HOURS} hours, or immediately when the host ends the group or places the order.</li>
          <li><b>Chat usage window:</b> <code>chat_usage</code> rows enforce a rolling 24-hour cap of {CHAT_MESSAGES_PER_DAY} messages per user.</li>
          <li><b>What is not purged automatically:</b> <code>user</code>, <code>profile</code>, <code>chat</code>, <code>chat_usage</code>, and <code>order</code> tables have no automatic purge job or retention timer in this codebase. Local PGlite runs clear when the process stops.</li>
        </ul>

        <h2>Cookies and browser storage</h2>
        <ul>
          <li><b>Authentication cookie:</b> Better Auth sets a session cookie when you sign up or log in so API requests recognise your account. Twiggy sets no advertising or analytics cookies.</li>
          <li><b><code>localStorage</code>:</b> <code>twiggy_guest_token</code> (guest bearer token until you click <b>Forget me here</b> on <Link href="/profile">Profile</Link> or sign in/sign up), <code>twiggy_language</code> and <code>twiggy_language_waits</code> (chosen answer and page language), and <code>twiggy_voice_agreed</code> (records that you acknowledged the live-voice notice).</li>
          <li><b><code>sessionStorage</code>:</b> <code>twiggy_host_group_link</code> (host group invite link), <code>twiggy_group_friend_key</code> (friend group session key), and <code>twiggy_pending_prompt</code> / <code>twiggy_pending_spoken</code> (handoff before <code>/order</code> loads).</li>
        </ul>

        <h2>Voice</h2>
        <ul>
          <li><b>Live sound goes straight to Google:</b> when live voice is active, your browser opens a direct WebSocket to Google (<code>gemini-4-live</code>) with a 15-minute single-session token from <code>POST /api/voice/session</code>. Live sound travels from your browser straight to Google and can include any private details you say aloud; Twiggy&apos;s server never receives or stores audio recordings. Google also receives up to 100 dish names and city restaurant names for recognition accuracy, plus Genie&apos;s spoken answer text (never your account id or restaurant descriptions, and no address except one you say yourself, which Genie reads back).</li>
          <li><b>Free-tier terms:</b> per Google&apos;s Gemini API Terms, free-tier inputs may be used to improve Google&apos;s products and may be read by human reviewers. Do not speak private personal details.</li>
          <li><b>Region block &amp; browser fallback:</b> on Vercel, requests from the EEA, UK, or Switzerland (<code>x-vercel-ip-country</code>) cannot start live voice or free-tier Google cleaning. When live voice hits limits (12 sessions/user/hour, 40/IP/hour, or Google&apos;s 5 concurrent sessions) or is unavailable, browser speech recognition (<code>SpeechRecognition</code>) runs without requesting local-only processing, so your browser vendor may route audio to its own speech service.</li>
        </ul>

        <h2>Your choices and how to end a key</h2>
        <ul>
          <li><b>Revoke MCP / guest keys:</b> signed-in users can open <Link href="/profile">Profile</Link> and press <b>End this key</b> (<code>DELETE /api/tokens/&#123;id&#125;</code>) to revoke a single key, or press <b>End all keys</b> (<code>DELETE /api/tokens</code>), which appears when two or more active keys exist. Guests can press <b>Forget me here</b> to clear <code>twiggy_guest_token</code> from browser storage, or send <code>DELETE /api/tokens</code> with their bearer token.</li>
          <li><b>Disconnect an assistant:</b> <Link href="/profile">Profile</Link> lists each assistant that you connected by signing in. Press <b>Disconnect</b>: this deletes your permission and its tokens at once (<code>DELETE /api/assistant-connections/&#123;id&#125;</code>).</li>
          <li><b>Password reset vs closed account routes:</b> when mail is switched on, <code>/forgot</code> and <code>/reset</code> send a Gmail link that resets your password and ends all active sessions, API keys, connected assistants, and pending reset tokens. Better Auth&apos;s account-deletion and email-change routes remain disabled (<code>404</code>) in <code>src/server/auth.ts</code> so shared demo accounts cannot be deleted or reassigned by other visitors.</li>
        </ul>

        <h2>Scope and what is not covered here</h2>
        <ul>
          <li><b>Date and scope:</b> Updated 26 December 2026 for the Twiggy Genie codebase (home site, <code>/order</code>, <code>/browse</code>, <code>/group</code>, <code>/profile</code>, <code>/mcp</code>, live voice, and password reset).</li>
          <li><b>External behaviour outside this code:</b> host retention logs on Vercel or Neon, upstream model/SMTP provider policies, and browser speech-service routing are governed by those providers rather than this repository.</li>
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
