import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Writes docs/third-party-licences.md from package-lock.json and the licence files of the installed packages.
// `--check` changes nothing and fails when the file is old.
const FILE = 'docs/third-party-licences.md';
type Locked = { version: string; license?: string; dev?: boolean; devOptional?: boolean; optional?: boolean; peer?: boolean };
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')) as { packages: Record<string, Locked> };

const rows: { name: string; version: string; licence: string }[] = [];
const missing: string[] = [];
const texts = new Map<string, string[]>();
for (const [path, { version, license, dev, devOptional, optional }] of Object.entries(lock.packages)) {
  if (!path || dev || devOptional) continue;
  const name = path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length);
  if (!existsSync(path)) {
    // Builds for other systems (macOS, Windows). They are never installed here, so only their name can be given.
    if (!optional) throw new Error(`${path} is not installed. Run npm ci first.`);
    if (!license) throw new Error(`${path} names no licence.`);
    rows.push({ name, version, licence: `${license} (not installed here)` });
    continue;
  }
  const own = JSON.parse(readFileSync(join(path, 'package.json'), 'utf8')) as { license?: string };
  const licence = own.license ?? license;
  if (!licence) throw new Error(`${path} names no licence.`);
  rows.push({ name, version, licence });
  const files = readdirSync(path).filter((file) => /^(licen[cs]e|copying|notice)/i.test(file) && !/\.(js|ts|json)$/.test(file));
  if (!files.length) missing.push(`${name} ${version}`);
  for (const file of files) {
    const text = readFileSync(join(path, file), 'utf8').replace(/\r/g, '').replace(/[ \t]+$/gm, '').trim();
    texts.set(text, [...new Set([...(texts.get(text) ?? []), `${name} ${version}`])]);
  }
}
const seen = new Set<string>();
const packages = rows.filter((row) => !seen.has(JSON.stringify(row)) && seen.add(JSON.stringify(row))).sort((a, b) => a.name.localeCompare(b.name, 'en') || a.version.localeCompare(b.version, 'en'));
const kinds = Object.entries(Object.groupBy(packages, ({ licence }) => licence.replace(' (not installed here)', ''))).sort((a, b) => b[1]!.length - a[1]!.length);

const page = `# Licences of the packages in Twiggy Genie

Made by \`npm run licences\` from \`package-lock.json\`. Do not edit it by hand. Tools that only build or test the app are left out.
${packages.length} packages: ${kinds.map(([licence, list]) => `${list!.length} ${licence}`).join(', ')}.

| Package | Version | Licence |
| --- | --- | --- |
${packages.map(({ name, version, licence }) => `| ${name} | ${version} | ${licence} |`).join('\n')}

${missing.length ? `Without a licence file of their own in the package: ${[...new Set(missing)].sort().join(', ')}.\n\n` : ''}## The map of an order

The map is drawn by MapLibre GL JS, which is in the list above. Its pictures are no package: the browser loads them from [OpenFreeMap](https://openfreemap.org) while an order is open. The scheme of the tiles is [OpenMapTiles](https://www.openmaptiles.org/), the data is from [OpenStreetMap](https://www.openstreetmap.org/copyright), under the Open Database License. Their credit line stands on the map. OpenFreeMap is free, without a key and without a promise to stay ([terms](https://openfreemap.org/tos/)); without it the app draws the way itself.

## The texts

${[...texts].sort((a, b) => b[1].length - a[1].length || a[1][0]!.localeCompare(b[1][0]!, 'en')).map(([text, names]) => `### ${names.join(', ')}\n\n~~~text\n${text}\n~~~`).join('\n\n')}
`;
if (process.argv.includes('--check')) {
  if (!existsSync(FILE) || readFileSync(FILE, 'utf8') !== page) throw new Error(`${FILE} is old. Run npm run licences.`);
} else writeFileSync(FILE, page);
console.log(`${packages.length} packages, ${kinds.map(([licence, list]) => `${licence}: ${list!.length}`).join(', ')}, ${missing.length} without a file`);
