import { useContext, useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { ShopContext } from '../Context/ShopContext'
import HeartIcon from './HeartIcon'
import { BagIcon, CloseIcon, MenuIcon, SearchIcon, UserIcon } from './Icons'
import NotificationBell from './NotificationBell'

const LINKS = [
  ['/', 'Home'],
  ['/collection', 'Shop'],
  ['/about', 'About'],
  ['/contact', 'Contact'],
]

export function Wordmark({ className = '' }) {
  return (
    <span className={`font-display text-2xl tracking-tight text-ink ${className}`}>
      Z<span className='text-accent'>·</span>Collections
    </span>
  )
}

// Small round count on an icon, e.g. items in the cart
function Count({ value }) {
  if (!value) return null
  return (
    <span data-count className='absolute -top-1 -right-1.5 min-w-4 h-4 px-1 rounded-full bg-accent text-white text-[10px] font-semibold leading-4 text-center'>
      {value}
    </span>
  )
}

function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false)
  const { setShowSearch, getCartCount, navigate, token, logout, wishlist } = useContext(ShopContext)
  const { pathname } = useLocation()

  // Close the phone menu with Escape
  useEffect(() => {
    if (!menuOpen) return
    const onKey = (event) => event.key === 'Escape' && setMenuOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  // Search lives on the shop page
  const openSearch = () => {
    setShowSearch(true)
    if (!pathname.startsWith('/collection')) navigate('/collection')
  }

  const iconButton = 'relative w-10 h-10 flex items-center justify-center rounded-full text-ink hover:bg-sand transition-colors cursor-pointer'
  const cartCount = getCartCount()

  return (
    <>
      <aside aria-label='Store notice' className='bg-ink text-paper text-[11px] sm:text-xs tracking-wide text-center py-2 px-4'>
        7-day returns on every order · Cash on delivery available
      </aside>

      <header className='sticky top-0 z-30 bg-paper/90 backdrop-blur border-b border-line'>
        <div className='page h-16 sm:h-18 grid grid-cols-[1fr_auto_1fr] items-center'>
          <div className='flex items-center gap-2'>
            <button type='button' onClick={() => setMenuOpen(true)} className={`${iconButton} md:hidden -ml-2`} aria-label='Open menu' aria-expanded={menuOpen}>
              <MenuIcon />
            </button>
            <nav className='hidden md:flex items-center gap-1 text-sm' aria-label='Main'>
              {LINKS.map(([to, label]) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  className={({ isActive }) => `px-3 py-2 rounded-full transition-colors ${isActive ? 'bg-sand text-ink font-semibold' : 'text-gray-600 hover:text-ink'}`}
                >
                  {label}
                </NavLink>
              ))}
            </nav>
          </div>

          <Link to='/' aria-label='Z-Collections home'>
            <Wordmark />
          </Link>

          <div className='flex items-center justify-end gap-0.5 sm:gap-1'>
            <button type='button' onClick={openSearch} className={iconButton} aria-label='Search'>
              <SearchIcon />
            </button>

            <div className='group relative hidden sm:block'>
              <button type='button' onClick={() => navigate(token ? '/profile' : '/login')} className={iconButton} aria-label={token ? 'My account' : 'Log in'}>
                <UserIcon />
              </button>
              {token && (
                <div className='invisible opacity-0 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100 transition-opacity absolute right-0 top-full pt-2 z-10'>
                  <div className='card w-44 py-2 text-sm shadow-lg shadow-ink/5'>
                    <Link to='/profile' className='block px-4 py-2 hover:bg-gray-50'>My account</Link>
                    <Link to='/orders' className='block px-4 py-2 hover:bg-gray-50'>Orders</Link>
                    <Link to='/wishlist' className='block px-4 py-2 hover:bg-gray-50'>Wishlist</Link>
                    <Link to='/notifications' className='block px-4 py-2 hover:bg-gray-50'>Notifications</Link>
                    <button type='button' onClick={logout} className='block w-full text-left px-4 py-2 hover:bg-gray-50 cursor-pointer text-muted'>Log out</button>
                  </div>
                </div>
              )}
            </div>

            {token && <div className='hidden sm:block'><NotificationBell /></div>}

            <Link to='/wishlist' className={`${iconButton} hidden sm:flex`} aria-label={`Wishlist, ${wishlist.length} item${wishlist.length === 1 ? '' : 's'}`}>
              <HeartIcon className='w-5 h-5' />
              <Count value={wishlist.length} />
            </Link>

            <Link to='/cart' className={iconButton} aria-label={`Cart, ${cartCount} item${cartCount === 1 ? '' : 's'}`}>
              <BagIcon />
              <Count value={cartCount} />
            </Link>
          </div>
        </div>
      </header>

      {/* Phone menu */}
      <div className={`fixed inset-0 z-40 md:hidden ${menuOpen ? '' : 'pointer-events-none'}`} aria-hidden={!menuOpen}>
        <div onClick={() => setMenuOpen(false)} className={`absolute inset-0 bg-ink/40 transition-opacity ${menuOpen ? 'opacity-100' : 'opacity-0'}`} />
        <div
          role='dialog'
          aria-label='Menu'
          className={`absolute inset-y-0 left-0 w-[82%] max-w-80 bg-paper flex flex-col transition-transform duration-300 ${menuOpen ? 'translate-x-0' : '-translate-x-full'}`}
        >
          <div className='flex items-center justify-between px-5 h-16 border-b'>
            <Wordmark className='text-xl' />
            <button type='button' onClick={() => setMenuOpen(false)} className={iconButton} aria-label='Close menu' tabIndex={menuOpen ? 0 : -1}>
              <CloseIcon />
            </button>
          </div>
          <nav className='flex flex-col p-3 text-lg font-display' aria-label='Menu links'>
            {[...LINKS, ['/wishlist', 'Wishlist'], ...(token ? [['/orders', 'Orders'], ['/notifications', 'Notifications'], ['/profile', 'My account']] : [['/login', 'Log in']])].map(([to, label]) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                tabIndex={menuOpen ? 0 : -1}
                onClick={() => setMenuOpen(false)}
                className={({ isActive }) => `px-4 py-3 rounded-xl ${isActive ? 'bg-sand' : ''}`}
              >
                {label}
              </NavLink>
            ))}
          </nav>
          {token && (
            <button type='button' tabIndex={menuOpen ? 0 : -1} onClick={() => { setMenuOpen(false); logout() }} className='mt-auto m-5 btn btn-outline'>
              Log out
            </button>
          )}
        </div>
      </div>
    </>
  )
}

export default Navbar
