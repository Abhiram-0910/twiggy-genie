'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { DocNavEntry } from '@/content/site/docs';

const GROUPS: DocNavEntry['group'][] = ['Getting started', 'Tools', 'Rules and flow', 'Reference'];

export function DocsNav({ items, currentSlug }: { items: DocNavEntry[]; currentSlug: string }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const clean = query.trim().toLowerCase();

  const matches = useMemo(() => {
    if (!clean) return null;
    const hits: { href: string; title: string; subtitle?: string }[] = [];
    for (const item of items) {
      if (item.title.toLowerCase().includes(clean) || item.slug.toLowerCase().includes(clean)) {
        hits.push({ href: item.href, title: item.title, subtitle: item.group });
      }
      for (const h of item.headings) {
        if (h.heading.toLowerCase().includes(clean)) {
          hits.push({ href: `${item.href}#${h.id}`, title: h.heading, subtitle: item.title });
        }
      }
    }
    return hits;
  }, [clean, items]);

  return (
    <aside className="docs-side" aria-label="Documentation navigation">
      <div className="docs-search">
        <label className="vh" htmlFor="docs-search-input">Search docs titles and headings</label>
        <input
          id="docs-search-input"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search titles & headings…"
        />
      </div>

      {matches ? (
        <div className="docs-search-results" role="region" aria-live="polite" aria-label="Search results">
          {matches.length === 0 ? (
            <p className="soft">No matching title or heading.</p>
          ) : (
            <ul>
              {matches.map((hit) => (
                <li key={hit.href + hit.title}>
                  <Link href={hit.href} onClick={() => setQuery('')}>
                    <span>{hit.title}</span>
                    {hit.subtitle && <small className="soft">{hit.subtitle}</small>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <>
          <button
            type="button"
            className="btn wide docs-menu-btn"
            aria-expanded={open}
            onClick={() => setOpen((cur) => !cur)}
          >
            {open ? 'Hide documentation pages' : `All documentation pages (${items.length})`}
          </button>
          <nav className={`docs-tree ${open ? 'open' : ''}`} aria-label="Docs pages">
            {GROUPS.map((group) => (
              <div key={group} className="docs-group">
                <p className="docs-group-title">{group}</p>
                <ul>
                  {items.filter((i) => i.group === group).map((item) => (
                    <li key={item.slug}>
                      <Link
                        href={item.href}
                        aria-current={item.slug === currentSlug ? 'page' : undefined}
                        onClick={() => setOpen(false)}
                      >
                        {item.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </>
      )}
    </aside>
  );
}
