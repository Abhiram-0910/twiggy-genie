import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { SiteFooter } from '@/components/site/SiteFooter';
import { SiteHeader } from '@/components/site/SiteHeader';
import { fonts } from '../fonts';
import './site.css';

export const metadata: Metadata = {
  metadataBase: new URL('https://twiggy-genie-abhiram.vercel.app'),
  title: { default: 'Twiggy: order food from chat or any MCP assistant', template: '%s | Twiggy' },
  description: 'Tell Genie what you want to eat, or connect Claude Code, Cursor, VS Code, or MCP Inspector. Every dish is checked in code against your diet, allergies, budget, and arrival time before you say yes.',
  icons: { icon: '/icon.svg' },
  openGraph: {
    type: 'website',
    siteName: 'Twiggy Genie',
    title: 'Twiggy: order food from chat or any MCP assistant',
    description: 'Every dish is checked in code against your diet, allergies, budget, and arrival time before you say yes.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Twiggy: order food from chat or any MCP assistant',
    description: 'Every dish is checked in code against your diet, allergies, budget, and arrival time before you say yes.',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#1a1614',
  interactiveWidget: 'resizes-content',
};

/** The pages to read. Its own document: a step into the app loads the page anew, with the styles of the app. */
export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={fonts}>
      <body className="site">
        <a className="btn firm skip" href="#content">Skip to the content</a>
        <SiteHeader />
        <main id="content">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
