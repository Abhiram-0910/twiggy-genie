import type { Metadata, Viewport } from 'next';
import { Albert_Sans, IBM_Plex_Mono, IBM_Plex_Sans } from 'next/font/google';
import type { ReactNode } from 'react';
import { SiteHeader } from '@/components/SiteHeader';
import './globals.css';

const albertSans = Albert_Sans({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-albert',
  display: 'swap',
});

const ibmPlexSans = IBM_Plex_Sans({
  subsets: ['latin'],
  weight: ['400', '600'],
  variable: '--font-plex-sans',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '600'],
  variable: '--font-plex-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Twiggy Genie | Proof before yes',
  description: 'Order food across six Indian cities with every diet rule, allergen check, rupee limit, and ETA verified on a duplicate bill before you say yes.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#efebe2',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${albertSans.variable} ${ibmPlexSans.variable} ${ibmPlexMono.variable}`}>
      <body className="min-h-dvh flex flex-col">
        <a className="skip-link" href="#main">Skip to content</a>
        <SiteHeader />
        <main id="main" className="flex-1">
          {children}
        </main>
        <footer className="border-t border-[var(--color-rule)] pt-[var(--space-lg)] pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] lg:pb-[var(--space-lg)] mt-[var(--space-2xl)]">
          <div className="container-ledger flex flex-wrap items-center justify-between gap-[var(--space-sm)] text-sm text-[var(--color-muted)]">
            <p>Twiggy Genie checks diet, allergens, budget, and delivery time in code before placing any order.</p>
            <p>Six cities: Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
