import type { Metadata, Viewport } from 'next';
import { Archivo, Noto_Sans_Devanagari, Noto_Sans_Telugu } from 'next/font/google';
import type { ReactNode } from 'react';
import { DeskProvider } from '@/components/frame/DeskProvider';
import { ASK_AGAIN_ABOVE, CONFIRMATION_MINUTES } from '@/domain/confirm';
import './styles/tokens.css';
import './styles/base.css';
import './styles/buttons.css';
import './styles/nav.css';
import './styles/say.css';
import './styles/ask.css';
import './styles/fit.css';
import './styles/sheet.css';
import './styles/road.css';
import './styles/pages.css';
import './styles/forms.css';
import './styles/frame.css';

// latin-ext brings the rupee sign. The width axis gives the condensed headlines without a second font.
const archivo = Archivo({ subsets: ['latin', 'latin-ext'], axes: ['wdth'], variable: '--font-archivo', display: 'swap' });
// Loaded only when a text needs them.
const devanagari = Noto_Sans_Devanagari({ subsets: ['devanagari'], variable: '--font-devanagari', display: 'swap', preload: false, adjustFontFallback: false });
const telugu = Noto_Sans_Telugu({ subsets: ['telugu'], variable: '--font-telugu', display: 'swap', preload: false, adjustFontFallback: false });

export const metadata: Metadata = {
  title: { default: 'Twiggy Genie: say it, see the bill, then say yes', template: '%s | Twiggy Genie' },
  description: 'Say what you want to eat, what you never eat and what it may cost. Genie checks every dish and shows you the bill. Nothing is ordered until you say yes.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#1a1614', interactiveWidget: 'resizes-content' };

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${archivo.variable} ${devanagari.variable} ${telugu.variable}`}>
      <body><DeskProvider limits={{ askAgainAbove: ASK_AGAIN_ABOVE, billMinutes: CONFIRMATION_MINUTES }}>{children}</DeskProvider></body>
    </html>
  );
}
