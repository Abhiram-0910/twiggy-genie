import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { DeskProvider } from '@/components/frame/DeskProvider';
import { ASK_AGAIN_ABOVE, CONFIRMATION_MINUTES } from '@/domain/confirm';
import { fonts } from '../fonts';
import './app.css';

export const metadata: Metadata = {
  title: { default: 'Twiggy Genie: say it, see the bill, then say yes', template: '%s | Twiggy Genie' },
  description: 'Say what you want to eat, what you never eat and what it may cost. Genie checks every dish and shows you the bill. Nothing is ordered until you say yes.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#1a1614', interactiveWidget: 'resizes-content' };

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={fonts}>
      <body><DeskProvider limits={{ askAgainAbove: ASK_AGAIN_ABOVE, billMinutes: CONFIRMATION_MINUTES }}>{children}</DeskProvider></body>
    </html>
  );
}
