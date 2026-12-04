import { useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ShopContext } from '../Context/ShopContext'
import Title from '../Components/Title'

function Notifications() {
  const { notifications, unreadCount, loadNotifications, markNotificationRead, markAllNotificationsRead, removeNotification, navigate, token } = useContext(ShopContext)
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)

  useEffect(() => {
    loadNotifications(page, unreadOnly).then((data) => data && setPages(data.pages))
  }, [loadNotifications, page, unreadOnly])

  const open = async (item) => {
    if (!item.read) await markNotificationRead(item._id)
    navigate(item.link || '/notifications')
  }

  if (!token) {
    return (
      <section className='pt-10 pb-16'>
        <Title as='h1' size='page' eyebrow='Your account' title='Notifications' />
        <div className='card mt-6 p-8 text-center'>
          <p className='text-muted mb-4'>Log in to see your notifications.</p>
          <Link to='/login' state={{ from: '/notifications' }} className='btn btn-primary'>Log in</Link>
        </div>
      </section>
    )
  }

  return (
    <section className='pt-10 pb-16'>
      <Title as='h1' size='page' eyebrow='Your account' title='Notifications' />
      <div className='mt-6 flex flex-wrap items-center justify-between gap-3'>
        <div className='flex gap-2' role='group' aria-label='Filter notifications'>
          {[false, true].map((value) => <button key={String(value)} type='button' onClick={() => { setPage(1); setUnreadOnly(value) }} className={`btn btn-sm ${unreadOnly === value ? 'btn-primary' : 'btn-outline'}`}>{value ? 'Unread' : `All${unreadCount ? ` (${unreadCount})` : ''}`}</button>)}
        </div>
        <button type='button' disabled={!unreadCount} onClick={markAllNotificationsRead} className='link text-sm disabled:opacity-40'>Mark all as read</button>
      </div>
      <div className='card mt-4 divide-y divide-line overflow-hidden'>
        {notifications.length ? notifications.map((item) => (
          <div key={item._id} className={`flex items-start gap-4 p-4 sm:p-5 ${item.read ? '' : 'bg-accent-soft/30'}`}>
            {item.image && <img src={item.image} alt='' className='w-14 h-16 object-cover rounded-lg shrink-0' />}
            <button type='button' onClick={() => open(item)} className='flex-1 min-w-0 text-left'>
              <span className='flex items-center gap-2 font-semibold text-sm'>{item.title}{!item.read && <span className='w-2 h-2 rounded-full bg-accent' />}</span>
              <span className='block text-sm text-muted mt-1'>{item.message}</span>
              <time className='block text-xs text-muted mt-2' dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time>
            </button>
            <button type='button' onClick={() => removeNotification(item._id)} className='text-xs text-muted hover:text-ink'>Dismiss</button>
          </div>
        )) : <div className='p-10 text-center text-sm text-muted'>No notifications here. <Link to='/collection' className='link'>Browse the collection</Link>.</div>}
      </div>
      {pages > 1 && <div className='mt-5 flex justify-center items-center gap-4 text-sm'><button type='button' disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className='btn btn-outline btn-sm'>Previous</button><span>Page {page} of {pages}</span><button type='button' disabled={page >= pages} onClick={() => setPage((value) => value + 1)} className='btn btn-outline btn-sm'>Next</button></div>}
    </section>
  )
}

export default Notifications
