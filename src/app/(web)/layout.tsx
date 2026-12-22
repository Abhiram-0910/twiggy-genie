import type { Metadata } from 'next';
import { Hanken_Grotesk, Hepta_Slab, IBM_Plex_Mono } from 'next/font/google';
import type { ReactNode } from 'react';
import { SiteHeader } from '@/components/SiteHeader';
import './globals.css';

const hepta = Hepta_Slab({
  subsets: ['latin'],
  weight: ['600'],
  variable: '--font-hepta',
  display: 'swap',
});

const hanken = Hanken_Grotesk({
  subsets: ['latin'],
  weight: ['400', '600'],
  variable: '--font-hanken',
  display: 'swap',
});

const ibmMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400'],
  variable: '--font-ibm-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Twiggy Genie | Proof before yes',
  description: 'Order food across six Indian cities with every diet rule, allergen check, rupee limit, and ETA verified in code before you say yes.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${hepta.variable} ${hanken.variable} ${ibmMono.variable}`}>
      <body className="min-h-dvh flex flex-col">
        <a className="skip-link" href="#main">Skip to content</a>
        <SiteHeader />
        <main id="main" className="flex-1">
          {children}
        </main>
        <footer className="border-t border-[var(--color-rule)] py-[var(--space-lg)] mt-[var(--space-2xl)]">
          <div className="container-ledger flex flex-wrap items-center justify-between gap-[var(--space-sm)] text-sm text-[var(--color-muted)]">
            <p>Twiggy Genie checks diet, allergens, budget, and delivery time in code before placing any order.</p>
            <p>Six cities: Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
