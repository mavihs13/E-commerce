import { useContext, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ShopContext } from '../Context/ShopContext'
import { BellIcon } from './Icons'

function NotificationBell() {
  const { notifications, unreadCount, loadNotifications, markNotificationRead, markAllNotificationsRead, navigate } = useContext(ShopContext)
  const [open, setOpen] = useState(false)
  const root = useRef(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event) => {
      if (!root.current?.contains(event.target)) setOpen(false)
    }
    const onKeyDown = (event) => event.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    loadNotifications(1, false, 8)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open, loadNotifications])

  const openNotification = async (notification) => {
    if (!notification.read) await markNotificationRead(notification._id)
    setOpen(false)
    navigate(notification.link || '/notifications')
  }

  return (
    <div className='relative' ref={root}>
      <button type='button' className='relative w-10 h-10 flex items-center justify-center rounded-full text-ink hover:bg-sand transition-colors cursor-pointer' aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <BellIcon />
        {unreadCount > 0 && <span className='absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-accent text-white text-[10px] font-semibold leading-4 text-center'>{unreadCount > 99 ? '99+' : unreadCount}</span>}
      </button>
      {open && (
        <div className='absolute right-0 top-full mt-2 z-50 w-[min(22rem,calc(100vw-2rem))] card shadow-xl overflow-hidden'>
          <div className='flex justify-between items-center px-4 py-3 border-b'>
            <h2 className='font-semibold text-sm'>Notifications</h2>
            <button type='button' onClick={markAllNotificationsRead} className='text-xs link'>Mark all read</button>
          </div>
          <div className='max-h-[24rem] overflow-y-auto divide-y divide-line'>
            {notifications.length ? notifications.slice(0, 8).map((item) => (
              <button type='button' key={item._id} onClick={() => openNotification(item)} className={`w-full text-left flex gap-3 p-3 hover:bg-gray-50 ${item.read ? '' : 'bg-accent-soft/40'}`}>
                {item.image && <img src={item.image} alt='' className='w-11 h-12 object-cover rounded-md shrink-0' />}
                <span className='min-w-0'>
                  <span className='block text-sm font-medium truncate'>{item.title}</span>
                  <span className='block text-xs text-muted line-clamp-2'>{item.message}</span>
                </span>
                {!item.read && <span className='mt-1 w-2 h-2 rounded-full bg-accent shrink-0' />}
              </button>
            )) : <p className='p-5 text-sm text-muted'>You’re all caught up.</p>}
          </div>
          <Link to='/notifications' onClick={() => setOpen(false)} className='block text-center text-sm font-medium px-4 py-3 border-t hover:bg-gray-50'>View all notifications</Link>
        </div>
      )}
    </div>
  )
}

export default NotificationBell
