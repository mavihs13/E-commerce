import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import { useAdminNotifications } from '../context/useAdminNotifications'

export default function Notifications() {
  const { notifications, unreadCount, loadNotifications, markRead, markAllRead, removeNotification } = useAdminNotifications()
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const navigate = useNavigate()

  useEffect(() => {
    loadNotifications(page, unreadOnly).then((data) => data && setPages(data.pages))
  }, [loadNotifications, page, unreadOnly])

  const open = async (item) => {
    if (!item.read) await markRead(item._id)
    navigate(item.link || '/orders')
  }

  return (
    <>
      <PageHeader title='Notifications' note={unreadCount ? `${unreadCount} unread alert${unreadCount === 1 ? '' : 's'}` : 'You’re all caught up.'}>
        <button type='button' disabled={!unreadCount} onClick={markAllRead} className='btn btn-outline btn-sm'>Mark all read</button>
      </PageHeader>
      <div className='flex gap-2 mb-4'>
        {[false, true].map((value) => <button key={String(value)} type='button' onClick={() => { setPage(1); setUnreadOnly(value) }} className={`btn btn-sm ${unreadOnly === value ? 'btn-primary' : 'btn-outline'}`}>{value ? 'Unread' : 'All'}</button>)}
      </div>
      <div className='card divide-y divide-line overflow-hidden'>
        {notifications.length ? notifications.map((item) => <div key={item._id} className={`flex items-start gap-4 p-4 ${item.read ? '' : 'bg-accent-soft/30'}`}>
          <button type='button' onClick={() => open(item)} className='flex-1 min-w-0 text-left'>
            <span className='flex items-center gap-2 text-sm font-semibold'>{item.title}{!item.read && <span className='w-2 h-2 rounded-full bg-accent' />}</span>
            <span className='block text-sm text-muted mt-1'>{item.message}</span>
            <time className='block text-xs text-muted mt-2' dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time>
          </button>
          <button type='button' onClick={() => removeNotification(item._id)} className='text-xs text-muted hover:text-ink'>Dismiss</button>
        </div>) : <p className='p-10 text-center text-sm text-muted'>No notifications to show.</p>}
      </div>
      {pages > 1 && <div className='mt-5 flex justify-center items-center gap-4 text-sm'>
        <button type='button' disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className='btn btn-outline btn-sm'>Previous</button>
        <span>Page {page} of {pages}</span>
        <button type='button' disabled={page >= pages} onClick={() => setPage((value) => value + 1)} className='btn btn-outline btn-sm'>Next</button>
      </div>}
    </>
  )
}
