import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// The app calls the server at /api/... on its OWN address. Vite passes those calls on to
// the sync server on this laptop (port 4000) and removes "/api". So a phone only needs ONE
// URL (the app's), which also works through an HTTPS tunnel. Example:
//   phone -> https://xyz.trycloudflare.com/api/health -> Vite -> http://localhost:4000/health
const apiProxy = {
  '/api': {
    target: 'http://localhost:4000',
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/api/, ''),
  },
}

// Cloudflare quick tunnels give a random https://<words>.trycloudflare.com address.
// Vite only answers hostnames it trusts; the leading dot allows every such subdomain.
const allowedHosts = ['.loca.lt', '.trycloudflare.com', '.ngrok-free.app']

// https://vite.dev/config/
export default defineConfig({
  server: {
    host: true, // same as --host: reachable from phones on the same Wi-Fi
    allowedHosts,
    proxy: apiProxy,
    // Let the dev server read the seed files in ../docs/sample-data
    fs: { allow: ['.', '../docs'] },
  },
  // `vite preview` serves the BUILT app (with the service worker, so it works offline).
  // This is the one to open on the phone.
  preview: {
    host: true,
    port: 4173,
    strictPort: true,
    allowedHosts,
    proxy: apiProxy,
  },
  plugins: [
    react(),
    tailwindcss(),
    // The service worker caches the whole app shell (HTML, JS, CSS, fonts)
    // so the app opens with zero internet after the first visit.
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        id: '/',
        name: 'Galla Petti',
        short_name: 'Galla Petti',
        description: 'Offline-first credit ledger and stock book for kirana shops.',
        theme_color: '#240816',
        background_color: '#240816',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        // PNGs: Android needs 192 and 512 px icons to offer "Install app".
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
      workbox: {
        // Fonts are self-hosted (woff2), so precache them too.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // Server calls must always go to the network, never get the cached app page instead.
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
})
