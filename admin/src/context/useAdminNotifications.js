import { useContext } from 'react'
import { AdminNotificationsContext } from './notificationsContext'

export function useAdminNotifications() {
  const context = useContext(AdminNotificationsContext)
  if (!context) throw new Error('useAdminNotifications must be used within AdminNotificationsProvider')
  return context
}
