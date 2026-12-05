const configuredBackendUrl = import.meta.env.VITE_BACKEND_URL?.trim()

if (!configuredBackendUrl) {
  throw new Error('VITE_BACKEND_URL is required. Set it in the Admin Vercel project and redeploy.')
}

let parsedBackendUrl
try {
  parsedBackendUrl = new URL(configuredBackendUrl)
} catch {
  throw new Error('VITE_BACKEND_URL must be an absolute HTTP(S) origin.')
}

if (!['http:', 'https:'].includes(parsedBackendUrl.protocol)
  || parsedBackendUrl.pathname !== '/'
  || parsedBackendUrl.search
  || parsedBackendUrl.hash) {
  throw new Error('VITE_BACKEND_URL must contain only the backend origin, without an /api path.')
}

export const backendUrl = parsedBackendUrl.origin

export const apiUrl = (path) => {
  const endpoint = `/${String(path).replace(/^\/+/, '')}`
  if (!endpoint.startsWith('/api/')) {
    throw new Error('Admin API paths must start with /api/.')
  }
  return `${backendUrl}${endpoint}`
}
