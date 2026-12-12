import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  // Let the dev server read the seed files in ../docs/sample-data
  server: { fs: { allow: ['.', '../docs'] } },
  plugins: [
    react(),
    tailwindcss(),
    // The service worker caches the whole app shell (HTML, JS, CSS, fonts)
    // so the app opens with zero internet after the first visit.
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Galla Petti',
        short_name: 'Galla Petti',
        description: 'Offline-first credit ledger and stock book for kirana shops.',
        theme_color: '#240816',
        background_color: '#240816',
        display: 'standalone',
        start_url: '/',
        icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
      workbox: {
        // Fonts are self-hosted (woff2), so precache them too.
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
      },
    }),
  ],
})
