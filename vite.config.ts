import { defineConfig, type Plugin } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';

const port = Number(process.env.PORT) || 4310;

export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "manifest-src 'self'",
  "worker-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
].join('; ');

// Only for the production build: the dev server needs its HMR client and websocket.
function contentSecurityPolicy(): Plugin {
  return {
    name: 'einkauf-csp',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: () => [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY },
          injectTo: 'head-prepend',
        },
      ],
    },
  };
}

export const APP_NAME = 'Einkauf – Einkaufslisten';
export const APP_SHORT_NAME = 'Einkauf';
const BACKGROUND_COLOR = '#E6EAEE';

export default defineConfig({
  base: './',
  plugins: [
    svelte(),
    contentSecurityPolicy(),
    VitePWA({
      // "prompt": a new version waits until the user taps "Neu laden".
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        id: './',
        name: APP_NAME,
        short_name: APP_SHORT_NAME,
        description: 'Schnelle Einkaufslisten für das Smartphone. Alle Daten bleiben auf deinem Gerät.',
        lang: 'de',
        dir: 'ltr',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: BACKGROUND_COLOR,
        theme_color: BACKGROUND_COLOR,
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  server: {
    port,
    strictPort: true,
  },
  preview: {
    port,
    strictPort: true,
    host: '127.0.0.1',
    // No frame-ancestors here: the local preview must stay embeddable in preview panes.
    // Production hosts add `frame-ancestors 'none'` themselves (see README).
    headers: {
      'Content-Security-Policy': CONTENT_SECURITY_POLICY,
    },
  },
  build: {
    target: 'es2022',
  },
});
