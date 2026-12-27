import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const origin = process.env.UI_URL ?? 'http://127.0.0.1:3001';
const mcp = new URL('/mcp', origin).href;
const inspector = process.env.TWIGGY_INSPECTOR_BIN;
if (!inspector) throw new Error('Set TWIGGY_INSPECTOR_BIN to an installed MCP Inspector launcher.');

const sandbox = await mkdtemp(join(tmpdir(), 'twiggy-oauth-clients-'));
const env = {
  ...process.env,
  CLAUDE_CONFIG_DIR: join(sandbox, 'claude'),
  MCP_STORAGE_DIR: join(sandbox, 'inspector'),
  MCP_AUTO_OPEN_ENABLED: 'false',
  TERM: 'dumb',
  NO_COLOR: '1',
};
const active = new Set();

function authorizeWith(command, args) {
  const process = spawn(command, args, { cwd: sandbox, env, stdio: ['pipe', 'pipe', 'pipe'] });
  active.add(process);
  let output = '';
  const exit = new Promise((resolve) => {
    process.once('close', (code) => {
      active.delete(process);
      resolve(code);
    });
  });
  const url = new Promise((resolve, reject) => {
    function heard(data) {
      output += data.toString().replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
      // Parse the complete terminal line, including clients that wrap the URL in a hyperlink.
      const line = output.slice(0, output.lastIndexOf('\n') + 1).replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '');
      const found = /https?:\/\/[^\s"'<>]+\/api\/auth\/oauth2\/authorize\?[^\s"'<>]+/.exec(line)?.[0];
      if (found) resolve(found);
    }
    process.stdout.on('data', heard);
    process.stderr.on('data', heard);
    process.once('error', reject);
    void exit.then((code) => {
      const diagnostic = output.split(/\r?\n/).filter(Boolean).at(-1)?.replace(/https?:\/\/\S+/g, '[URL]');
      reject(new Error(`${command} exited ${code} before requesting browser sign-in${diagnostic ? ` (${diagnostic})` : ''}`));
    });
  });
  return { child: process, url, exit, output: () => output };
}

async function approve(browser, flow, callbackViaStdin) {
  const ctx = await browser.newContext();
  try {
    const page = await ctx.newPage();
    const started = await Promise.race([flow.url, new Promise((_, reject) => {
      const timer = setTimeout(() => reject(new Error('Client did not open an authorization URL within 35 seconds')), 35_000);
      timer.unref();
    })]);
    const requested = new URL(started);
    assert.equal(requested.searchParams.get('code_challenge_method'), 'S256');
    const callback = requested.searchParams.get('redirect_uri');
    assert.ok(callback);
    if (callbackViaStdin) await ctx.route(callback + '*', (route) => route.fulfill({ status: 200, body: 'Copy the local callback' }));
    const response = await page.goto(started);
    const reached = new URL(page.url());
    const error = response && response.status() >= 400 ? await response.json().catch(() => ({})) : {};
    assert.equal(reached.pathname, '/assistant-sign-in',
      `Client received HTTP ${response?.status()} at ${reached.pathname}: ${error.error ?? 'no OAuth error code'}; ${error.error_description ?? ''}
Resource matches the MCP URL: ${requested.searchParams.getAll('resource').join() === mcp}`);
    assert.equal(reached.searchParams.get('error'), null,
      reached.searchParams.get('error_description') ?? 'The client failed before reaching sign-in');
    await page.getByRole('link', { name: 'I am new here' }).click();
    await page.getByLabel('Your name').fill('MCP client check');
    await page.getByLabel('Email', { exact: true }).fill(`oauth-${randomBytes(12).toString('hex')}@example.test`);
    await page.getByLabel('Password', { exact: true }).fill(randomBytes(18).toString('base64url'));
    const signupAnswer = page.waitForResponse((response) => response.url().endsWith('/api/auth/sign-up/email'));
    await page.getByRole('button', { name: 'Create my account', exact: true }).click();
    assert.equal((await signupAnswer).status(), 200, 'Twiggy signup failed while signing in from the client');
    await page.getByRole('heading', { name: 'Your food rules' }).waitFor({ timeout: 20_000 });
    await page.getByLabel('City', { exact: true }).selectOption('Bengaluru');
    await page.getByLabel('Diet', { exact: true }).selectOption('veg');
    await page.getByRole('button', { name: 'Save and continue' }).click();
    await page.getByRole('heading', { name: 'Allow this connection?' }).waitFor({ timeout: 20_000 });
    await page.getByRole('button', { name: 'Allow', exact: true }).click();
    await page.waitForURL(callback + '*');
    if (callbackViaStdin) flow.child.stdin.write(page.url() + '\n');
    assert.equal(await flow.exit, 0);
    return requested.searchParams.get('client_id').startsWith('https://') ? 'CIMD' : 'dynamic registration';
  } finally {
    await ctx.close();
  }
}

const browser = await chromium.launch({ headless: true, executablePath: process.env.TWIGGY_TEST_CHROMIUM });
try {
  // The PTY enables the Inspector's interactive sign-in prompt while Playwright handles the browser.
  const command = [inspector, '--cli', mcp, '--transport', 'http', '--method', 'tools/list', '--format', 'json'];
  if (!command.every((arg) => /^[\w.:/@-]+$/.test(arg))) throw new Error('Inspector test needs an unquoted fixture path and local URL.');
  const inspection = authorizeWith('script', ['-q', '-e', '-c', command.join(' '), '/dev/null']);
  const inspectedWith = await approve(browser, inspection, false);
  const resultLine = inspection.output().split(/\r?\n/).find((line) => line.startsWith('{') && line.includes('"tools"'));
  assert.ok(resultLine, 'Inspector did not print its tools');
  const result = JSON.parse(resultLine);
  assert.equal((result.result ?? result).tools.length, 9);
  console.log(`MCP Inspector signed in by ${inspectedWith} and listed 9 tools`);

  const added = spawnSync('claude', ['mcp', 'add', '--scope', 'user', '--transport', 'http', 'twiggy-round82', mcp], { cwd: sandbox, env, encoding: 'utf8' });
  assert.equal(added.status, 0, 'Could not add the isolated, header-free Claude Code connection');
  const login = authorizeWith('script', ['-q', '-e', '-E', 'never', '-c', 'claude mcp login --no-browser twiggy-round82', '/dev/null']);
  const signedInWith = await approve(browser, login, true);
  const health = spawnSync('claude', ['mcp', 'get', 'twiggy-round82'], { cwd: sandbox, env, encoding: 'utf8' });
  assert.equal(health.status, 0);
  assert.match(health.stdout, /connected/i);
  assert.doesNotMatch(health.stdout, /needs authentication|not connected/i);
  console.log(`Claude Code signed in by ${signedInWith} and reports connected`);
} finally {
  for (const child of active) child.kill();
  await browser.close();
  await rm(sandbox, { recursive: true, force: true });
}
