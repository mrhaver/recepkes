import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Op GitHub Pages draait de app onder /<repo-naam>/. Lokaal onder /.
const base = process.env.VITE_BASE ?? '/';
const beta = process.env.VITE_OMGEVING === 'beta';

export default defineConfig({
  base,
  plugins: [
    react(),
    // Beta: andere naam op het beginscherm (iPhone leest apple-mobile-web-app-title)
    {
      name: 'beta-html',
      transformIndexHtml: (html: string) =>
        beta
          ? html
              .replace('<title>Recepkes</title>', '<title>Recepkes beta</title>')
              .replace('name="apple-mobile-web-app-title" content="Recepkes"', 'name="apple-mobile-web-app-title" content="Recepkes β"')
              .replace(/name="theme-color" content="[^"]*"/, 'name="theme-color" content="#b4561d"')
          : html,
    },
    VitePWA({
      // Zelf bepalen wanneer een nieuwe versie wordt geladen (src/main.tsx): niet midden in het scrollen of typen
      registerType: 'prompt',
      injectRegister: false, // registratie gebeurt in src/main.tsx
      includeAssets: ['icon.svg', 'apple-touch-icon.png', 'icon-maskable-512.png'],
      manifest: {
        name: beta ? 'Recepkes beta' : 'Recepkes',
        short_name: beta ? 'Recepkes β' : 'Recepkes',
        description: 'Recepten, boodschappen en weekmenu voor het huishouden',
        lang: 'nl',
        theme_color: beta ? '#b4561d' : '#2f6b4f',
        background_color: '#faf7f2',
        display: 'standalone',
        start_url: '.',
        scope: '.',
        // Android/Chrome: links binnen de app (ook deellinks) openen in de geïnstalleerde app
        handle_links: 'preferred',
        launch_handler: { client_mode: ['navigate-existing', 'auto'] },
        // Android/Chrome: Recepkes in het deelmenu. Gedeelde link → Nieuw recept van link (zie src/lib/gedeeld.ts)
        share_target: { action: './', method: 'GET', params: { title: 'title', text: 'text', url: 'url' } },
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        cleanupOutdatedCaches: true,
        // Pushmeldingen tonen en openen (public/push-sw.js)
        importScripts: ['push-sw.js'],
        skipWaiting: false,
        clientsClaim: true,
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        // Deelpagina's met linkvoorbeeld niet door de app laten afvangen
        navigateFallbackDenylist: [/\/recept\//, /\/uitnodiging\//],
        runtimeCaching: [
          {
            // Tekstherkenning (Tesseract) en Nederlands taalbestand: na de eerste keer offline beschikbaar
            urlPattern: ({ url }) => url.hostname === 'cdn.jsdelivr.net' && /\/npm\/(tesseract|@tesseract)/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'ocr', expiration: { maxEntries: 20 }, cacheableResponse: { statuses: [0, 200] } },
          },
          {
            // Supabase-data: eerst netwerk, offline terugvallen op laatst geladen versie
            urlPattern: ({ url }) => url.hostname.endsWith('supabase.co') && url.pathname.startsWith('/rest/'),
            handler: 'NetworkFirst',
            method: 'GET',
            options: { cacheName: 'supabase-data', networkTimeoutSeconds: 4 },
          },
        ],
      },
    }),
  ],
  test: { environment: 'node' },
} as any);
