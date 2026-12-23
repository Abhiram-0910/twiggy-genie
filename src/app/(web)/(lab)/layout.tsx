import type { Metadata, Viewport } from 'next';
import { Anek_Devanagari, Anek_Latin, Anek_Telugu, Archivo, IBM_Plex_Sans } from 'next/font/google';
import type { ReactNode } from 'react';
import './foundation.css';

const archivo = Archivo({ subsets: ['latin', 'latin-ext'], variable: '--font-archivo' });
const anek = Anek_Latin({ subsets: ['latin', 'latin-ext'], variable: '--font-anek' });
const plex = IBM_Plex_Sans({ subsets: ['latin', 'latin-ext'], weight: ['400', '500', '600'], variable: '--font-plex' });
// Loaded only when a text needs them.
const devanagari = Anek_Devanagari({ subsets: ['devanagari'], variable: '--font-devanagari', preload: false, adjustFontFallback: false });
const telugu = Anek_Telugu({ subsets: ['telugu'], variable: '--font-telugu', preload: false, adjustFontFallback: false });

export const metadata: Metadata = { title: 'Design lab | Twiggy Genie', robots: { index: false } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };

/** An own root layout, so that nothing of the painted look reaches the new foundation. */
export default function LabLayout({ children }: { children: ReactNode }) {
  const fonts = [archivo, anek, plex, devanagari, telugu].map((font) => font.variable).join(' ');
  return (
    <html lang="en" className={fonts}>
      <body>{children}</body>
    </html>
  );
}
