import { Archivo, Noto_Sans_Devanagari, Noto_Sans_Telugu } from 'next/font/google';

// latin-ext brings the rupee sign. The width axis gives the condensed headlines without a second font.
const archivo = Archivo({ subsets: ['latin', 'latin-ext'], axes: ['wdth'], variable: '--font-archivo', display: 'swap' });
// Loaded only when a text needs them.
const devanagari = Noto_Sans_Devanagari({ subsets: ['devanagari'], variable: '--font-devanagari', display: 'swap', preload: false, adjustFontFallback: false });
const telugu = Noto_Sans_Telugu({ subsets: ['telugu'], variable: '--font-telugu', display: 'swap', preload: false, adjustFontFallback: false });

/** The app and the site stand in two documents and share one type. */
export const fonts = `${archivo.variable} ${devanagari.variable} ${telugu.variable}`;
