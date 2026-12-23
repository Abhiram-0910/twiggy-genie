import type { Metadata, Viewport } from 'next';
import { Hind, Hind_Guntur, Shrikhand } from 'next/font/google';
import type { ReactNode } from 'react';
import { SiteHeader } from '@/components/SiteHeader';
import './globals.css';

const shrikhand = Shrikhand({ subsets: ['latin'], weight: '400', variable: '--font-shrikhand', display: 'swap' });

// Hind also brings Devanagari and the rupee sign. The browser loads those files only when a text needs them.
const hind = Hind({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-hind', display: 'swap' });

const hindGuntur = Hind_Guntur({
  subsets: ['telugu'], weight: ['400', '500', '600', '700'], variable: '--font-guntur', display: 'swap',
  preload: false, adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: 'Twiggy Genie | Proof before yes',
  description: 'Say what you cannot eat and what you will spend. Genie checks every dish in code and shows you the bill. Nothing is ordered until you say yes.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#d9261c',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${shrikhand.variable} ${hind.variable} ${hindGuntur.variable}`}>
      <body className="min-h-dvh flex flex-col">
        <a className="skip-link" href="#main">Skip to content</a>
        <div className="awning" aria-hidden="true" />
        <SiteHeader />
        <main id="main" className="flex-1">
          {children}
        </main>
      </body>
    </html>
  );
}
