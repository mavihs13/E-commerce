import React from 'react'
import { NavLink, useLocation } from 'react-router-dom'
<<<<<<< HEAD
import { BellIcon, LogoutIcon, OrdersIcon, PlusIcon, ProductsIcon, Wordmark } from './Icons'
import { useAdminNotifications } from '../context/useAdminNotifications'
=======
import { LogoutIcon, OrdersIcon, PlusIcon, ProductsIcon, TagIcon, Wordmark } from './Icons'
>>>>>>> 33cc07db3b53141afa246d5b8cf246d95dae66ff

const LINKS = [
  ['/orders', 'Orders', OrdersIcon],
  ['/list', 'Products', ProductsIcon],
  ['/add', 'Add product', PlusIcon],
<<<<<<< HEAD
  ['/notifications', 'Notifications', BellIcon],
=======
  ['/coupons', 'Coupons', TagIcon],
>>>>>>> 33cc07db3b53141afa246d5b8cf246d95dae66ff
]

// A sidebar on wide screens, and a top bar with tabs on phones and tablets
const Sidebar = ({ setToken }) => {
  const { pathname } = useLocation()
  const { unreadCount } = useAdminNotifications()
  // Editing a product counts as being in Products
  const linkClass = (to) => ({ isActive }) =>
    `flex flex-col sm:flex-row items-center gap-1 sm:gap-3 rounded-xl sm:rounded-full px-2 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-medium whitespace-nowrap transition-colors ${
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

      <nav aria-label='Admin sections' className='grid grid-cols-4 gap-1 px-3 pb-3 sm:flex sm:px-5 lg:flex-col lg:px-4 lg:pb-0 lg:flex-1'>
        {LINKS.map(([to, label, LinkIcon]) => (
          <NavLink key={to} to={to} className={linkClass(to)}>
            <LinkIcon className='w-5 h-5 shrink-0' />
            <span>{label}{to === '/notifications' && unreadCount > 0 ? ` (${unreadCount})` : ''}</span>
          </NavLink>
        ))}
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
