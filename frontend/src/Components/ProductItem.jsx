import React, { useContext } from 'react'
import { Link } from 'react-router-dom'
import { ShopContext } from '../Context/ShopContext'
import HeartIcon from './HeartIcon'
import { RatingBadge } from './Stars'

function ProductItem({ id, image, name, price, soldOut, rating, reviews }) {
  const { currency, wishlist, toggleWishlist } = useContext(ShopContext)
  const saved = wishlist.includes(id)
  // A second photo, when there is one, shows on hover
  const [front, back] = image

  return (
    <div className='relative group'>
      <Link className='block text-ink' to={`/product/${id}`}>
        <div className='relative overflow-hidden rounded-xl bg-gray-100 aspect-4/5'>
          <img
            src={front}
            alt={name}
            loading='lazy'
            className={`absolute inset-0 w-full h-full object-cover transition duration-500 group-hover:scale-[1.03] ${back ? 'group-hover:opacity-0' : ''} ${soldOut ? 'opacity-60 grayscale-30' : ''}`}
          />
          {back && (
            <img src={back} alt='' loading='lazy' className='absolute inset-0 w-full h-full object-cover opacity-0 transition duration-500 group-hover:opacity-100 group-hover:scale-[1.03]' />
          )}
          {soldOut && (
            <span className='absolute bottom-3 left-3 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-semibold tracking-[0.12em]'>SOLD OUT</span>
          )}
        </div>
        <div className='pt-3 flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-3'>
          <p className='text-sm leading-snug line-clamp-2 group-hover:underline underline-offset-4 decoration-gray-300'>{name}</p>
          <p className='text-sm font-semibold whitespace-nowrap'>{currency}{price}</p>
        </div>
        <div className='mt-1'><RatingBadge rating={rating} count={reviews} /></div>
      </Link>
      {/* Outside the link, so tapping it doesn't open the product */}
      <button
        type='button'
        onClick={() => toggleWishlist(id)}
        aria-pressed={saved}
        aria-label={saved ? `Remove ${name} from wishlist` : `Save ${name} to wishlist`}
        title={saved ? 'Remove from wishlist' : 'Save to wishlist'}
        className={`absolute top-3 right-3 w-9 h-9 rounded-full bg-white/95 shadow-sm flex items-center justify-center cursor-pointer transition hover:scale-110 ${saved ? 'text-accent' : 'text-ink'}`}
      >
        <HeartIcon filled={saved} className='w-4 h-4' />
      </button>
    </div>
  )
}

// Placeholder cards shown while products load
export function ProductSkeletons({ count }) {
  return Array.from({ length: count }, (_, index) => (
    <div key={index} className='animate-pulse' aria-hidden='true'>
      <div className='rounded-xl bg-gray-200 aspect-4/5'></div>
      <div className='h-3 rounded bg-gray-200 mt-3 w-4/5'></div>
      <div className='h-3 rounded bg-gray-200 mt-2 w-1/4'></div>
    </div>
  ))
}

// The grid every product list uses: two columns on phones, four from tablets up
// unless columns says otherwise
export function ProductGrid({ children, columns = 'md:grid-cols-4', className = '' }) {
  return <div className={`grid grid-cols-2 ${columns} gap-x-4 gap-y-8 sm:gap-x-6 ${className}`}>{children}</div>
}

export default ProductItem
