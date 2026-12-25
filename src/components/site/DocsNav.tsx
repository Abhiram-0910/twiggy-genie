'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { DocNavEntry, ToolPurpose } from '@/content/site/docs';

const GROUPS: DocNavEntry['group'][] = ['Getting started', 'Tools', 'Rules and flow', 'Reference'];
const TOOL_PURPOSES: ToolPurpose[] = ['Find', 'Cart', 'Confirm', 'After the order'];

type SearchHit = {
  href: string;
  title: string;
  subtitle: string;
  kind: 'Page' | 'Heading' | 'Tool / Error';
};

export function DocsNav({ items, currentSlug }: { items: DocNavEntry[]; currentSlug: string }) {
  const router = useRouter();
  const [modalOpen, setModalOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onGlobalKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing = target && (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable
      );

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setModalOpen(true);
        return;
      }
      if (!typing && event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        setModalOpen(true);
      }
    }
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

  useEffect(() => {
    if (modalOpen) {
      inputRef.current?.focus();
    }
  }, [modalOpen]);

  function openSearch() {
    setQuery('');
    setActiveIdx(0);
    setModalOpen(true);
  }

  function closeSearch() {
    setModalOpen(false);
    setQuery('');
    setActiveIdx(0);
    triggerRef.current?.focus();
  }

  const hits = useMemo<SearchHit[]>(() => {
    const clean = query.trim().toLowerCase();
    if (!clean) {
      return items.slice(0, 12).map((item) => ({
        href: item.href,
        title: item.title,
        subtitle: item.subgroup ? `${item.group} / ${item.subgroup}` : item.group,
        kind: 'Page',
      }));
    }
    const found: SearchHit[] = [];
    const seen = new Set<string>();
    const add = (hit: SearchHit) => {
      const key = `${hit.href}::${hit.title}`;
      if (seen.has(key)) return;
      seen.add(key);
      found.push(hit);
    };

    for (const item of items) {
      if (item.title.toLowerCase().includes(clean) || item.slug.toLowerCase().includes(clean)) {
        add({
          href: item.href,
          title: item.title,
          subtitle: item.subgroup ? `${item.group} / ${item.subgroup}` : item.group,
          kind: 'Page',
        });
      }
      for (const h of item.headings) {
        if (h.heading.toLowerCase().includes(clean)) {
          add({
            href: `${item.href}#${h.id}`,
            title: h.heading,
            subtitle: item.title,
            kind: 'Heading',
          });
        }
      }
      for (const term of item.searchTerms) {
        if (term.toLowerCase().includes(clean)) {
          const anchor = item.slug === 'errors' && /^(DAILY_LIMIT|CHAT_BUSY|RECEIPT_OUTDATED|MODEL_UNAVAILABLE|TIME_LIMIT|STEP_LIMIT)/.test(term)
            ? '#chat-errors'
            : item.slug === 'errors'
              ? '#refusal-codes'
              : '';
          add({
            href: `${item.href}${anchor}`,
            title: `${term} — ${item.title}`,
            subtitle: item.group,
            kind: 'Tool / Error',
          });
        }
      }
    }
    return found.slice(0, 30);
  }, [items, query]);

  const safeActiveIdx = hits.length === 0 ? 0 : Math.min(activeIdx, hits.length - 1);

  function onInputKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeSearch();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (hits.length > 0) setActiveIdx((safeActiveIdx + 1) % hits.length);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (hits.length > 0) setActiveIdx((safeActiveIdx - 1 + hits.length) % hits.length);
      return;
    }
    if (event.key === 'Enter' && hits[safeActiveIdx]) {
      event.preventDefault();
      const targetHref = hits[safeActiveIdx]!.href;
      closeSearch();
      router.push(targetHref);
    }
  }

  return (
    <aside className="docs-side" aria-label="Documentation navigation">
      <button
        ref={triggerRef}
        type="button"
        id="docs-search-trigger"
        className="docs-search-btn"
        aria-haspopup="dialog"
        aria-expanded={modalOpen}
        onClick={openSearch}
      >
        <span>Search docs…</span>
        <span className="docs-kbd-group" aria-hidden="true">
          <kbd className="site-kbd">Ctrl+K</kbd> <kbd className="site-kbd">/</kbd>
        </span>
      </button>

      {modalOpen && (
        <div
          className="docs-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeSearch();
          }}
        >
          <div
            className="docs-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Search documentation"
          >
            <div className="docs-modal-top">
              <label className="vh" htmlFor="docs-search-input">Search tools, error codes, and headings</label>
              <input
                ref={inputRef}
                id="docs-search-input"
                type="search"
                autoFocus
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIdx(0);
                }}
                onKeyDown={onInputKeyDown}
                placeholder="Search tools, error codes, or headings…"
              />
              <button type="button" className="btn" onClick={closeSearch}>Esc</button>
            </div>
            <div className="docs-search-results" role="region" aria-live="polite" aria-label="Search results">
              {hits.length === 0 ? (
                <p className="soft">No matching tool, error code, or heading.</p>
              ) : (
                <ul>
                  {hits.map((hit, idx) => (
                    <li key={`${hit.href}::${hit.title}`}>
                      <Link
                        href={hit.href}
                        data-active={idx === safeActiveIdx ? 'true' : undefined}
                        onClick={() => closeSearch()}
                      >
                        <span>{hit.title}</span>
                        <small className="soft">{hit.kind} — {hit.subtitle}</small>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      <button
        type="button"
        className="btn wide docs-menu-btn"
        aria-expanded={mobileOpen}
        onClick={() => setMobileOpen((cur) => !cur)}
      >
        {mobileOpen ? 'Hide documentation pages' : `All documentation pages (${items.length})`}
      </button>

      <nav className={`docs-tree ${mobileOpen ? 'open' : ''}`} aria-label="Docs pages">
        {GROUPS.map((group) => {
          const groupItems = items.filter((i) => i.group === group);
          if (group !== 'Tools') {
            return (
              <div key={group} className="docs-group">
                <p className="docs-group-title">{group}</p>
                <ul>
                  {groupItems.map((item) => (
                    <li key={item.slug}>
                      <Link
                        href={item.href}
                        aria-current={item.slug === currentSlug ? 'page' : undefined}
                        onClick={() => setMobileOpen(false)}
                      >
                        {item.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            );
          }

          const overview = groupItems.find((i) => i.slug === 'tools');
          return (
            <div key={group} className="docs-group">
              <p className="docs-group-title">{group}</p>
              {overview && (
                <ul>
                  <li>
                    <Link
                      href={overview.href}
                      aria-current={overview.slug === currentSlug ? 'page' : undefined}
                      onClick={() => setMobileOpen(false)}
                    >
                      {overview.title}
                    </Link>
                  </li>
                </ul>
              )}
              {TOOL_PURPOSES.map((purpose) => {
                const subItems = groupItems.filter((i) => i.subgroup === purpose);
                return (
                  <div key={purpose} className="docs-group">
                    <p className="docs-group-title">{purpose}</p>
                    <ul>
                      {subItems.map((item) => (
                        <li key={item.slug}>
                          <Link
                            href={item.href}
                            aria-current={item.slug === currentSlug ? 'page' : undefined}
                            onClick={() => setMobileOpen(false)}
                          >
                            {item.title}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}
