import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'react-toastify'
import { AdminNotificationsContext } from './notificationsContext'
import { LIVE_ORDER, useLiveUpdates } from '../utils/live'
import { countsChanged } from '../utils/api'
const backendUrl = import.meta.env.VITE_BACKEND_URL

export function AdminNotificationsProvider({ token, children }) {
  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)

  const loadNotifications = useCallback(async (page = 1, unreadOnly = false, limit = 20) => {
    try {
      const { data } = await axios.post(`${backendUrl}/api/admin-notification/list`, { page, unreadOnly, limit }, { headers: { token } })
      if (!data.success) {
        if (!data.authFailed) toast.error(data.message)
        return null
      }
      setNotifications(data.notifications)
      setUnreadCount(data.unreadCount)
      return data
    } catch (error) {
      toast.error(error.message)
      return null
    }
  }, [token])

  const markRead = useCallback(async (notificationId) => {
    try {
      const { data } = await axios.post(`${backendUrl}/api/admin-notification/read`, { notificationId }, { headers: { token } })
      if (data.success) {
        setNotifications((current) => current.map((item) => item._id === notificationId ? data.notification : item))
        setUnreadCount((count) => Math.max(0, count - (notifications.some((item) => item._id === notificationId && !item.read) ? 1 : 0)))
        return true
      }
      if (!data.authFailed) toast.error(data.message)
      return false
    } catch (error) {
      toast.error(error.message)
      return false
    }
  }, [notifications, token])

  const markAllRead = useCallback(async () => {
    try {
      const { data } = await axios.post(`${backendUrl}/api/admin-notification/read-all`, {}, { headers: { token } })
      if (data.success) {
        setNotifications((current) => current.map((item) => ({ ...item, read: true, readAt: new Date().toISOString() })))
        setUnreadCount(0)
      } else if (!data.authFailed) toast.error(data.message)
    } catch (error) {
      toast.error(error.message)
    }
  }, [token])

  const removeNotification = useCallback(async (notificationId) => {
    try {
      const { data } = await axios.post(`${backendUrl}/api/admin-notification/remove`, { notificationId }, { headers: { token } })
      if (data.success) {
        const removed = notifications.find((item) => item._id === notificationId)
        setNotifications((current) => current.filter((item) => item._id !== notificationId))
        if (removed && !removed.read) setUnreadCount((count) => Math.max(0, count - 1))
      } else if (!data.authFailed) toast.error(data.message)
    } catch (error) {
      toast.error(error.message)
    }
  }, [notifications, token])

  const navigate = useNavigate()

  const refresh = useCallback(async () => {
    try {
      const [list, unread] = await Promise.all([
        axios.post(`${backendUrl}/api/admin-notification/list`, { page: 1, limit: 8 }, { headers: { token } }),
        axios.post(`${backendUrl}/api/admin-notification/unread`, {}, { headers: { token } }),
      ])
      if (list.data.success) setNotifications(list.data.notifications)
      if (unread.data.success) setUnreadCount(unread.data.count)
    } catch (error) {
      console.error('Could not refresh admin notifications:', error)
    }
  }, [token])

  // Live updates: new orders, cancellations and return requests arrive as they happen.
  // Order changes also refresh the menu badges and any open order list.
  const live = useLiveUpdates(backendUrl, token, {
    order: (update) => {
      countsChanged()
      window.dispatchEvent(new CustomEvent(LIVE_ORDER, { detail: update }))
    },
    notification: (item) => {
      refresh()
      toast.info(`${item.title}. ${item.message}`, { onClick: () => navigate(item.link || '/orders') })
    },
    'notifications:changed': () => refresh(),
  })

  // Catch up on login and whenever live updates connect or drop. Without them, check every minute.
  useEffect(() => {
    refresh()
    const interval = live ? null : window.setInterval(refresh, 60_000)
    const onFocus = () => { if (document.visibilityState === 'visible') refresh() }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      if (interval) window.clearInterval(interval)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [live, refresh])

  return (
    <AdminNotificationsContext.Provider value={{ notifications, unreadCount, loadNotifications, markRead, markAllRead, removeNotification }}>
      {children}
    </AdminNotificationsContext.Provider>
  )
}
