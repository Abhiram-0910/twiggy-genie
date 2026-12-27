import fs from 'node:fs';
import path from 'node:path';

export type ClientKey =
  | 'claude'
  | 'chatgpt'
  | 'claude-code'
  | 'cursor'
  | 'vscode'
  | 'gemini-cli'
  | 'inspector'
  | 'web-chat'
  | 'gemini-app';

export type ClientStatusMap = Record<ClientKey, string>;

const DEFAULT_STATUS = 'not tried yet';

const ALIASES: Array<[ClientKey, RegExp]> = [
  ['claude-code', /^claude\s+code$/i],
  ['claude', /^claude(?:\s*\(desktop|\s+desktop|\s+web)?/i],
  ['chatgpt', /^chatgpt/i],
  ['cursor', /^cursor$/i],
  ['vscode', /^vs\s*code$/i],
  ['gemini-cli', /^gemini\s+cli$/i],
  ['inspector', /^mcp\s+inspector/i],
  ['web-chat', /^(?:twiggy\s+)?web\s+chat/i],
  ['gemini-app', /^gemini\s+app/i],
];

/**
 * Parses `docs/client-status.md` if present; otherwise marks every client `"not tried yet"`.
 * Never invents test status without a line in `docs/client-status.md`.
 */
export function parseClientStatuses(markdown: string | null): ClientStatusMap {
  const result: ClientStatusMap = {
    claude: DEFAULT_STATUS,
    chatgpt: DEFAULT_STATUS,
    'claude-code': DEFAULT_STATUS,
    cursor: DEFAULT_STATUS,
    vscode: DEFAULT_STATUS,
    'gemini-cli': DEFAULT_STATUS,
    inspector: DEFAULT_STATUS,
    'web-chat': DEFAULT_STATUS,
    'gemini-app': DEFAULT_STATUS,
  };
  if (!markdown) return result;

  for (const rawLine of markdown.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith('|') || /^\|[\s:-|]+\|$/.test(line)) continue;
    const cells = line.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
    if (cells.length < 2) continue;
    const clientCell = cells[0]!.replace(/`/g, '').replace(/\s*\(.*\)$/, '').trim();
    const statusCell = cells[1]!.trim();
    if (!statusCell || /^client$/i.test(clientCell)) continue;
    for (const [key, pattern] of ALIASES) {
      if (pattern.test(clientCell) || pattern.test(cells[0]!.trim())) {
        result[key] = statusCell;
        break;
      }
    }
  }
  return result;
}

export function readClientStatuses(): ClientStatusMap {
  const file = path.join(process.cwd(), 'docs', 'client-status.md');
  if (!fs.existsSync(file)) return parseClientStatuses(null);
  return parseClientStatuses(fs.readFileSync(file, 'utf8'));
}
