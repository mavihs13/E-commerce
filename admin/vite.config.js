import process from 'node:process'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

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

export default defineConfig(({ mode }) => {
  const backendUrl = loadEnv(mode, process.cwd()).VITE_BACKEND_URL?.trim()
  if (!backendUrl) {
    throw new Error('VITE_BACKEND_URL is required to build the Admin app. Configure it in Vercel and redeploy.')
  }

  return {
    plugins: [
      react(),
      tailwindcss(),
      contentSecurityPolicy(backendUrl),
    ],
    server: {
      port: 5174
    }
  }
})