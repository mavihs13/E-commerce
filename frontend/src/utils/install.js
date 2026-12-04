import { useSyncExternalStore } from 'react'

// The browser offers to install the store once, early (often before React has drawn anything),
// so the offer is caught here when the app loads and kept until a shopper asks to install.
let offer = null
const listeners = new Set()
const changed = () => listeners.forEach((listener) => listener())

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    // Keep the offer for the store's own "Install the app" button
    event.preventDefault()
    offer = event
    changed()
  })
  window.addEventListener('appinstalled', () => {
    offer = null
    changed()
  })
}

const subscribe = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// canInstall: the browser can install the store right now. install(): shows its install dialog.
export function useInstallPrompt() {
  const canInstall = useSyncExternalStore(subscribe, () => Boolean(offer), () => false)
  const install = async () => {
    if (!offer) return false
    const current = offer
    offer = null
    changed()
    await current.prompt()
    const { outcome } = await current.userChoice
    return outcome === 'accepted'
  }
  return { canInstall, install }
}

// Whether the browser is connected, kept up to date
const subscribeOnline = (listener) => {
  window.addEventListener('online', listener)
  window.addEventListener('offline', listener)
  return () => {
    window.removeEventListener('online', listener)
    window.removeEventListener('offline', listener)
  }
}

export const useOnline = () => useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true)
