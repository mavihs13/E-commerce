import React, { useEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { BellIcon, DashboardIcon, LogoutIcon, OrdersIcon, PlusIcon, ProductsIcon, ReturnIcon, StarIcon, TagIcon, Wordmark } from './Icons'
import { adminPost, COUNTS_CHANGED } from '../utils/api'
import { useAdminNotifications } from '../context/useAdminNotifications'

// [address, label, icon, badge count from /api/admin/attention and unread notifications]
const LINKS = [
  ['/', 'Dashboard', DashboardIcon],
  ['/orders', 'Orders', OrdersIcon, (counts) => counts.toShip],
  ['/returns', 'Returns', ReturnIcon, (counts) => counts.returns + counts.refunds],
  ['/list', 'Products', ProductsIcon],
  ['/add', 'Add product', PlusIcon],
  ['/notifications', 'Notifications', BellIcon, (counts) => counts.unread],
  ['/coupons', 'Coupons', TagIcon],
  ['/reviews', 'Reviews', StarIcon],
]

const BADGE_NOTES = { '/orders': 'to send', '/returns': 'waiting', '/notifications': 'unread' }

// A sidebar on wide screens, and a top bar with a row of tabs on phones and tablets
const Sidebar = ({ token, setToken }) => {
  const { pathname } = useLocation()
  const { unreadCount } = useAdminNotifications()
  const nav = useRef(null)
  const [counts, setCounts] = useState(null)

  // What's waiting, for the badges: on load, on each page change and after actions
  useEffect(() => {
    let current = true
    const load = () =>
      adminPost('/api/admin/attention', {}, token)
        .then((data) => { if (current && data.success) setCounts(data) })
        .catch(() => {})
    load()
    window.addEventListener(COUNTS_CHANGED, load)
    return () => {
      current = false
      window.removeEventListener(COUNTS_CHANGED, load)
    }
  }, [token, pathname])

  // On phones the tabs scroll sideways; keep the open one in view
  useEffect(() => {
    nav.current?.querySelector('[aria-current="page"]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [pathname])

  // Editing a product counts as being in Products
  const linkClass = (to) => ({ isActive }) =>
    `relative shrink-0 flex flex-col sm:flex-row items-center gap-1 sm:gap-3 rounded-xl sm:rounded-full px-3 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-medium whitespace-nowrap transition-colors ${
      isActive || (to === '/list' && pathname.startsWith('/edit/')) ? 'bg-ink text-paper' : 'text-gray-600 hover:bg-sand hover:text-ink'
    }`

  return (
    <header className='sticky top-0 z-20 bg-white/90 backdrop-blur border-b border-line lg:h-screen lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r lg:flex lg:flex-col'>
      <div className='flex items-center justify-between gap-4 px-4 sm:px-6 h-16 lg:h-auto lg:px-6 lg:pt-8 lg:pb-8'>
        <div className='flex items-baseline gap-2 lg:flex-col lg:gap-1'>
          <Wordmark className='text-xl lg:text-2xl' />
          <span className='eyebrow'>Admin</span>
        </div>
        <button type='button' onClick={() => setToken('')} className='lg:hidden btn btn-ghost btn-sm'>
          <LogoutIcon className='w-4 h-4' /> Log out
        </button>
      </div>

      <nav
        ref={nav}
        aria-label='Admin sections'
        className='flex gap-1 overflow-x-auto px-3 pb-3 sm:px-5 lg:flex-col lg:overflow-visible lg:px-4 lg:pb-0 lg:flex-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
      >
        {LINKS.map(([to, label, LinkIcon, badge]) => {
          const count = (badge && badge({ toShip: 0, returns: 0, refunds: 0, ...counts, unread: unreadCount })) || 0
          return (
            <NavLink key={to} to={to} end={to === '/'} className={linkClass(to)}>
              <LinkIcon className='w-5 h-5 shrink-0' />
              <span className='lg:flex-1'>{label}</span>
              {count > 0 && (
                <span className='absolute top-0.5 right-1 sm:static min-w-5 h-5 px-1.5 rounded-full bg-accent text-white text-[11px] leading-5 font-semibold text-center'>
                  {count}
                  <span className='sr-only'> {BADGE_NOTES[to]}</span>
                </span>
              )}
            </NavLink>
          )
        })}
      </nav>

      <div className='hidden lg:block p-4 border-t border-line'>
        <button type='button' onClick={() => setToken('')} className='w-full flex items-center gap-3 rounded-full px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-sand hover:text-ink cursor-pointer'>
          <LogoutIcon className='w-5 h-5' /> Log out
        </button>
      </div>
    </header>
  )
}

export default Sidebar
