import type { MetadataRoute } from 'next';

/** Web app manifest: lets staff install the panel on a phone's home screen. Served at /manifest.webmanifest. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/dashboard',
    name: 'Maktab yordam xizmati',
    short_name: 'Yordam xizmati',
    description: 'O‘quvchilar, ota-onalar va o‘qituvchilar murojaatlariga javob beradigan xodimlar paneli.',
    lang: 'uz',
    dir: 'ltr',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    background_color: '#F5F7FB',
    theme_color: '#FFFFFF',
    categories: ['education', 'productivity'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      {
        name: 'Javob kutayotganlar',
        short_name: 'Kutmoqda',
        url: '/dashboard/unanswered',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Barcha murojaatlar',
        short_name: 'Murojaatlar',
        url: '/dashboard/inbox',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
    ],
  };
}
