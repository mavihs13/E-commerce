import { useEffect, useRef, useState } from 'react'
import { io } from 'socket.io-client'

// Pages listen for this window event to refetch when one of the customer's orders changes
export const LIVE_ORDER = 'live:order'

// Set VITE_LIVE_UPDATES=false when the backend runs where sockets can't (e.g. Vercel);
// the store then just checks for news every minute
const ENABLED = import.meta.env.VITE_LIVE_UPDATES !== 'false'

const EVENTS = ['order', 'notification', 'notifications:changed']

// Opens the live-updates connection for a login and calls handlers.order, handlers.notification
// and handlers['notifications:changed'] as the server pushes them.
// Returns whether it is connected, so callers can fall back to polling when it isn't.
export function useLiveUpdates(url, token, handlers) {
  const [connected, setConnected] = useState(false)
  const latest = useRef(handlers)
  useEffect(() => {
    latest.current = handlers
  })

  useEffect(() => {
    if (!ENABLED || !url || !token) return undefined
    const socket = io(url, { auth: { token }, transports: ['websocket'], reconnectionDelay: 2000, reconnectionDelayMax: 30000 })
    for (const event of EVENTS) socket.on(event, (data) => latest.current[event]?.(data))
    socket.on('connect', () => setConnected(true))
    socket.on('disconnect', () => setConnected(false))
    return () => {
      socket.disconnect()
      setConnected(false)
    }
  }, [url, token])

  return Boolean(ENABLED && url && token) && connected
}
