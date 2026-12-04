import React, { useContext, useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { ShopContext } from '../Context/ShopContext'
import { CloseIcon, SearchIcon } from './Icons'

// Search box under the header, shown on the shop page after pressing the search icon
function SearchBar() {
  const { search, setSearch, showSearch, setShowSearch } = useContext(ShopContext)
  const { pathname } = useLocation()
  const input = useRef(null)
  const visible = showSearch && pathname.startsWith('/collection')

  useEffect(() => {
    if (visible) input.current?.focus()
  }, [visible])

  if (!visible) return null

  return (
    <div className='border-b border-line bg-sand/60'>
      <div className='page py-4 flex items-center gap-3'>
        <label className='flex-1 flex items-center gap-3 bg-white border border-gray-300 rounded-full px-5 py-2.5 focus-within:border-ink'>
          <SearchIcon className='w-4 h-4 text-muted' />
          <input
            ref={input}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setShowSearch(false)}
            type='search'
            placeholder='Search for shirts, trousers, jackets…'
            aria-label='Search products'
            className='flex-1 outline-none bg-transparent text-sm'
          />
        </label>
        <button type='button' onClick={() => setShowSearch(false)} className='w-10 h-10 flex items-center justify-center rounded-full hover:bg-sand cursor-pointer' aria-label='Close search'>
          <CloseIcon className='w-4 h-4' />
        </button>
      </div>
    </div>
  )
}

export default SearchBar
