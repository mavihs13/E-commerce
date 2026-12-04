import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAdminNotifications } from '../context/useAdminNotifications'
import { BellIcon } from './Icons'

export default function NotificationBell() {
  const { notifications, unreadCount, loadNotifications, markRead, markAllRead } = useAdminNotifications()
  const [open, setOpen] = useState(false)
  const root = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (!open) return
    loadNotifications(1, false, 8)
    const onPointerDown = (event) => {
      if (!root.current?.contains(event.target)) setOpen(false)
    }
    const onKeyDown = (event) => event.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [loadNotifications, open])

  const openNotification = async (item) => {
    if (!item.read) await markRead(item._id)
    setOpen(false)
    navigate(item.link || '/notifications')
  }

  return (
    <div className='relative' ref={root}>
      <button type='button' onClick={() => setOpen((value) => !value)} aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`} aria-expanded={open} className='relative inline-flex items-center gap-2 rounded-full p-2 text-gray-600 hover:bg-sand hover:text-ink'>
        <BellIcon className='w-5 h-5' />
        {unreadCount > 0 && <span className='absolute top-0 right-0 min-w-4 h-4 px-1 rounded-full bg-accent text-white text-[10px] leading-4 text-center'>{unreadCount > 99 ? '99+' : unreadCount}</span>}
      </button>
      {open && <div className='absolute right-0 top-full mt-2 z-50 w-[min(22rem,calc(100vw-2rem))] card shadow-xl overflow-hidden'>
        <div className='flex justify-between items-center px-4 py-3 border-b'>
          <h2 className='font-semibold text-sm'>Notifications</h2>
          <button type='button' onClick={markAllRead} className='text-xs link'>Mark all read</button>
        </div>
        <div className='max-h-96 overflow-y-auto divide-y divide-line'>
          {notifications.length ? notifications.slice(0, 8).map((item) => <button key={item._id} type='button' onClick={() => openNotification(item)} className={`w-full text-left p-3 hover:bg-gray-50 ${item.read ? '' : 'bg-accent-soft/40'}`}>
            <span className='block text-sm font-medium'>{item.title}</span>
            <span className='block text-xs text-muted mt-1 line-clamp-2'>{item.message}</span>
          </button>) : <p className='p-5 text-sm text-muted'>You’re all caught up.</p>}
        </div>
        <Link to='/notifications' onClick={() => setOpen(false)} className='block text-center text-sm font-medium px-4 py-3 border-t hover:bg-gray-50'>View all notifications</Link>
      </div>}
    </div>
  )
}
