import type { DocBlock, DocPage, DocSection } from './docs';

function escapeMdCell(value: string): string {
  return value.replaceAll('|', '\\|').replaceAll('\n', ' ');
}

function blockToMarkdown(block: DocBlock): string {
  switch (block.type) {
    case 'p':
      return block.text;
    case 'quote':
      return `**${block.label}**\n\n> ${block.text}`;
    case 'ul':
      return block.items.map((item) => `- ${item}`).join('\n');
    case 'ol':
      return block.items.map((item, idx) => `${idx + 1}. ${item}`).join('\n');
    case 'code':
      return `${block.label ? `**${block.label}**\n\n` : ''}\`\`\`\n${block.code}\n\`\`\``;
    case 'table': {
      const head = `| ${block.headers.map(escapeMdCell).join(' | ')} |`;
      const sep = `| ${block.headers.map(() => '---').join(' | ')} |`;
      const rows = block.rows.map((row) => `| ${row.map(escapeMdCell).join(' | ')} |`);
      return [head, sep, ...rows].join('\n');
    }
    case 'links':
      return block.items
        .map((item) => `- [${item.label}](${item.href})${item.note ? ` — ${item.note}` : ''}`)
        .join('\n');
  }
}

/** Deterministic Markdown representation of any rendered documentation page. */
export function docToMarkdown(doc: DocPage): string {
  const lines: string[] = [`# ${doc.title}`, '', doc.description];

  if (doc.goals?.length) {
    lines.push('', '## Start by goal', '');
    for (const goal of doc.goals) {
      lines.push(`- [${goal.title}](${goal.href}) — ${goal.summary}`);
    }
  }

  for (const section of doc.sections) {
    lines.push('', `## ${section.heading}`);
    for (const block of section.blocks) {
      lines.push('', blockToMarkdown(block));
    }
  }

  lines.push('');
  return lines.join('\n');
}

function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-') || 'section';
}

function parseTableCells(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim().replaceAll('`', ''));
}

/** Parses a plain Markdown file (such as `docs/voice.md`) into a structured DocPage. */
export function parseMarkdownDoc(
  markdown: string,
  meta: { slug: string; href: string; group: DocPage['group']; fallbackTitle: string; fallbackDescription: string },
): DocPage {
  const rawLines = markdown.replace(/\r\n/g, '\n').split('\n');
  let title = meta.fallbackTitle;
  const introParagraphs: string[] = [];
  const sections: DocSection[] = [];
  let current: DocSection | null = null;
  let i = 0;

  const pushBlock = (block: DocBlock) => {
    if (!current) {
      current = { id: 'overview', heading: 'Overview', blocks: [] };
      sections.push(current);
    }
    current.blocks.push(block);
  };

  while (i < rawLines.length) {
    const line = rawLines[i]!;
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (trimmed.startsWith('# ') && title === meta.fallbackTitle && !current) {
      title = trimmed.slice(2).trim();
      i += 1;
      continue;
    }

    if (trimmed.startsWith('## ')) {
      const heading = trimmed.slice(3).trim();
      current = { id: slugifyHeading(heading), heading, blocks: [] };
      sections.push(current);
      i += 1;
      continue;
    }

    if (trimmed.startsWith('```')) {
      const label = trimmed.slice(3).trim() || undefined;
      const codeLines: string[] = [];
      i += 1;
      while (i < rawLines.length && !rawLines[i]!.trim().startsWith('```')) {
        codeLines.push(rawLines[i]!);
        i += 1;
      }
      i += 1;
      pushBlock({ type: 'code', label, code: codeLines.join('\n') });
      continue;
    }

    if (trimmed.startsWith('|') && i + 1 < rawLines.length && /^\|?\s*[-:| ]+\|/.test(rawLines[i + 1]!.trim())) {
      const headers = parseTableCells(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < rawLines.length && rawLines[i]!.trim().startsWith('|')) {
        rows.push(parseTableCells(rawLines[i]!));
        i += 1;
      }
      pushBlock({ type: 'table', headers, rows });
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < rawLines.length) {
        const t = rawLines[i]!.trim();
        if (/^\d+\.\s+/.test(t)) {
          items.push(t.replace(/^\d+\.\s+/, ''));
          i += 1;
        } else if (items.length && /^\s{2,}\S/.test(rawLines[i]!)) {
          items[items.length - 1] += ` ${t}`;
          i += 1;
        } else {
          break;
        }
      }
      pushBlock({ type: 'ol', items });
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < rawLines.length) {
        const t = rawLines[i]!.trim();
        if (/^[-*]\s+/.test(t)) {
          items.push(t.replace(/^[-*]\s+/, ''));
          i += 1;
        } else if (items.length && /^\s{2,}\S/.test(rawLines[i]!)) {
          items[items.length - 1] += ` ${t}`;
          i += 1;
        } else {
          break;
        }
      }
      pushBlock({ type: 'ul', items });
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < rawLines.length &&
      rawLines[i]!.trim() &&
      !rawLines[i]!.trim().startsWith('#') &&
      !rawLines[i]!.trim().startsWith('|') &&
      !rawLines[i]!.trim().startsWith('```') &&
      !/^(\d+\.|[-*])\s+/.test(rawLines[i]!.trim())
    ) {
      paraLines.push(rawLines[i]!.trim());
      i += 1;
    }
    const text = paraLines.join(' ');
    if (!current && introParagraphs.length === 0) {
      introParagraphs.push(text);
    } else if (!current) {
      pushBlock({ type: 'p', text });
    } else {
      pushBlock({ type: 'p', text });
    }
  }

  return {
    slug: meta.slug,
    href: meta.href,
    group: meta.group,
    title,
    description: introParagraphs[0] ?? meta.fallbackDescription,
    sections,
  };
}
