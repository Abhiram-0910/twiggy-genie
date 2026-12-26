import fs from 'node:fs';
import path from 'node:path';

export type InstalledPackageLicence = {
  name: string;
  version: string;
  license: string;
  group: 'dependencies' | 'devDependencies';
};

export type InstalledFontLicence = {
  family: string;
  source: string;
  subsets: string[];
  license: string;
};

/**
 * Reads installed package licences from `package.json` + `node_modules/<pkg>/package.json`
 * and font metadata from Next.js's bundled Google Font table at build time.
 */
export function readInstalledLicences(): {
  packages: InstalledPackageLicence[];
  fonts: InstalledFontLicence[];
} {
  const root = process.cwd();
  const rootPkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };

  const packages: InstalledPackageLicence[] = [];
  const groups: Array<['dependencies' | 'devDependencies', Record<string, string>]> = [
    ['dependencies', rootPkg.dependencies ?? {}],
    ['devDependencies', rootPkg.devDependencies ?? {}],
  ];

  for (const [group, entries] of groups) {
    for (const name of Object.keys(entries).sort()) {
      const pkgPath = path.join(root, 'node_modules', name, 'package.json');
      if (!fs.existsSync(pkgPath)) {
        packages.push({ name, version: entries[name]!, license: 'not installed locally', group });
        continue;
      }
      const parsed = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
        version?: string;
        license?: string | { type?: string };
        licenses?: Array<{ type?: string }>;
      };
      const license = typeof parsed.license === 'string'
        ? parsed.license
        : parsed.license?.type
          ?? (parsed.licenses?.map((l) => l.type).filter(Boolean).join(', ') || 'see package');
      packages.push({
        name,
        version: parsed.version ?? entries[name]!,
        license,
        group,
      });
    }
  }

  const fontDataPath = path.join(root, 'node_modules', 'next', 'dist', 'compiled', '@next', 'font', 'dist', 'google', 'font-data.json');
  const fontData = fs.existsSync(fontDataPath)
    ? (JSON.parse(fs.readFileSync(fontDataPath, 'utf8')) as Record<string, { subsets?: string[] }>)
    : {};

  const fontSpecs: Array<{ family: string; subsets: string[] }> = [
    { family: 'Archivo', subsets: ['latin', 'latin-ext'] },
    { family: 'Noto Sans Devanagari', subsets: ['devanagari'] },
    { family: 'Noto Sans Telugu', subsets: ['telugu'] },
  ];

  const fonts: InstalledFontLicence[] = fontSpecs.map((spec) => ({
    family: spec.family,
    source: fontData[spec.family] ? 'next/font/google (self-hosted at build time)' : 'next/font/google',
    subsets: spec.subsets,
    license: 'SIL Open Font License 1.1 (OFL-1.1)',
  }));

  return { packages, fonts };
}
