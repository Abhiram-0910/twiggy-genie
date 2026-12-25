import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { SiteFooter } from '@/components/site/SiteFooter';
import { SiteHeader } from '@/components/site/SiteHeader';
import { fonts } from '../fonts';
import './site.css';

export const metadata: Metadata = { title: { default: 'Twiggy', template: '%s | Twiggy' } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#1a1614' };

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
