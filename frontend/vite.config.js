import process from 'node:process'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

const DAY = 24 * 60 * 60

// Content Security Policy, added to index.html in production builds (the dev server needs
// inline scripts). It stops the browser running scripts from anywhere but the site itself,
// which keeps an injected script from reading the login token. connect-src names the API
// from VITE_BACKEND_URL, with its WebSocket address for live updates.
const contentSecurityPolicy = (backendUrl, extra = {}) => {
  const api = backendUrl ? new URL(backendUrl).origin : ''
  const socket = api.replace(/^http/, 'ws')
  const directives = {
    'default-src': ["'self'"],
    'script-src': ["'self'", ...(extra['script-src'] || [])],
    // React and the toast library set some styles inline
    'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
    'font-src': ["'self'", 'https://fonts.gstatic.com'],
    // Product photos come from Cloudinary or other https addresses; blob: is for upload previews
    'img-src': ["'self'", 'data:', 'blob:', 'https:', api].filter(Boolean),
    'connect-src': ["'self'", api, socket, ...(extra['connect-src'] || [])].filter(Boolean),
    'frame-src': extra['frame-src'] || ["'none'"],
    'worker-src': ["'self'"],
    'manifest-src': ["'self'"],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
  }
  const policy = Object.entries(directives).map(([name, values]) => `${name} ${values.join(' ')}`).join('; ')
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: (html) =>
      html.replace('<head>', `<head>
    <meta http-equiv="Content-Security-Policy" content="${policy}" />`),
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    // Razorpay's checkout loads its script, opens in a frame and reports back to its servers
    contentSecurityPolicy(loadEnv(mode, process.cwd()).VITE_BACKEND_URL, {
      'script-src': ['https://checkout.razorpay.com'],
      'connect-src': ['https://*.razorpay.com'],
      'frame-src': ['https://api.razorpay.com', 'https://checkout.razorpay.com'],
    }),
    // Makes the store installable and lets it open without a connection.
    // Only the app itself is stored up front; product photos are kept as shoppers see them.
    // From the API only the public catalogue is kept, and only for when the network is down:
    // carts, orders and accounts (all POSTs with a login token) are never stored.
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        id: '/',
        name: 'Z-Collections',
        short_name: 'Z-Collections',
        description: 'Everyday clothing for women, men and kids, chosen for comfort and made to last.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#f8f5f0',
        theme_color: '#1f1b17',
        categories: ['shopping', 'lifestyle'],
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Shop everything', short_name: 'Shop', url: '/collection' },
          { name: 'My orders', short_name: 'Orders', url: '/orders' },
          { name: 'Wishlist', short_name: 'Wishlist', url: '/wishlist' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,woff2,webp}', 'icons/*.png'],
        // Any page of the store opens from the stored app when offline
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // Products, filters, reviews and offers: always fetched fresh, the last copy used offline
            urlPattern: ({ url }) => /^\/api\/(product\/(list|filters|together)|review\/list|coupon\/offers)$/.test(url.pathname),
            method: 'GET',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'catalogue',
              networkTimeoutSeconds: 6,
              expiration: { maxEntries: 120, maxAgeSeconds: 7 * DAY },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Product and page photos bundled with the store
            urlPattern: ({ request, sameOrigin }) => sameOrigin && request.destination === 'image',
            handler: 'CacheFirst',
            options: { cacheName: 'store-images', expiration: { maxEntries: 150, maxAgeSeconds: 30 * DAY } },
          },
          {
            // Photos uploaded from the admin panel
            urlPattern: ({ url }) => url.hostname === 'res.cloudinary.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'product-photos',
              expiration: { maxEntries: 300, maxAgeSeconds: 30 * DAY },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: ({ url }) => url.hostname === 'fonts.googleapis.com',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'font-styles' },
          },
          {
            urlPattern: ({ url }) => url.hostname === 'fonts.gstatic.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'fonts',
              expiration: { maxEntries: 20, maxAgeSeconds: 365 * DAY },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  server:{port:5173}
}))
