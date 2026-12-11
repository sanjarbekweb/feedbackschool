import type { Metadata, Viewport } from 'next';
import { Onest } from 'next/font/google';
import './globals.css';
import { QueryProvider } from '@/lib/query-provider';
import { ThemeProvider } from '@/components/theme-provider';
import { PwaInit } from '@/components/pwa';
import { textSizeScript } from '@/lib/text-size-script';

// Self-hosted at build time: no request to Google from the user's browser.
const onest = Onest({ subsets: ['latin', 'latin-ext', 'cyrillic'], display: 'swap', variable: '--font-sans' });

export const metadata: Metadata = {
  title: { default: 'Maktab yordam xizmati', template: '%s · Maktab yordam xizmati' },
  description: 'O‘quvchilar, ota-onalar va o‘qituvchilar direktor, psixolog va maktab xodimlariga yozadigan Telegram bot va xodimlar paneli.',
  applicationName: 'Yordam xizmati',
  // Installed on iPhone: opens full-screen, with this name under the icon.
  appleWebApp: { capable: true, title: 'Yordam xizmati', statusBarStyle: 'default' },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  // Android Chrome: the keyboard shrinks the page, so the reply box stays visible.
  interactiveWidget: 'resizes-content',
  // Matches the top bar (surface). ThemeProvider rewrites it when the theme is toggled by hand.
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FFFFFF' },
    { media: '(prefers-color-scheme: dark)', color: '#141D31' },
  ],
};

const themeScript = `
(function() {
  try {
    var stored = localStorage.getItem('theme');
    var isDark = stored === 'dark' || (!stored && window.matchMedia('(prefers-color-scheme: dark)').matches);
    var root = document.documentElement;
    root.classList.toggle('dark', isDark);
    root.style.colorScheme = isDark ? 'dark' : 'light';
  } catch (e) {}
  // Catch the install prompt even if it fires before React hydrates (see lib/pwa.ts).
  window.addEventListener('beforeinstallprompt', function(e) { e.preventDefault(); window.__bip = e; });
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uz" className={onest.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript + textSizeScript }} />
      </head>
      <body className="min-h-screen">
        <ThemeProvider>
          <QueryProvider>{children}</QueryProvider>
          <PwaInit />
        </ThemeProvider>
      </body>
    </html>
  );
}
