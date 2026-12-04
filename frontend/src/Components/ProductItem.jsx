import React, {useContext} from 'react'
import { ShopContext } from '../Context/ShopContext'
import { Link } from 'react-router-dom'
import HeartIcon from './HeartIcon'

function ProductItem({id,image,name,price,soldOut }) {
    const {currency, wishlist, toggleWishlist}=useContext(ShopContext)
    const saved = wishlist.includes(id)
  return (
    <div className='relative group'>
      <Link className='text-gray-700 cursor-pointer' to={`/product/${id}`}>
          <div className='overflow-hidden relative bg-gray-100 aspect-[4/5]'>
              <img
                src={image[0]}
                alt={name}
                loading='lazy'
                className={`w-full h-full object-cover transition ease-in-out duration-300 group-hover:scale-110 ${soldOut ? 'opacity-60' : ''}`}
              />
              {soldOut && (
                <span className='absolute top-2 left-2 bg-white/90 text-xs px-2 py-1 tracking-wide'>SOLD OUT</span>
              )}
          </div>
          <p className='pt-3 text-sm line-clamp-2'>{name}</p>
          <p className='text-sm font-medium'>{currency}{price}</p>
      </Link>
      {/* Outside the link, so tapping it doesn't open the product */}
      <button
        type='button'
        onClick={()=>toggleWishlist(id)}
        aria-pressed={saved}
        aria-label={saved ? `Remove ${name} from wishlist` : `Save ${name} to wishlist`}
        title={saved ? 'Remove from wishlist' : 'Save to wishlist'}
        className={`absolute top-2 right-2 w-8 h-8 rounded-full bg-white/90 flex items-center justify-center cursor-pointer hover:scale-110 transition ${saved ? 'text-red-500' : 'text-gray-700'}`}
      >
        <HeartIcon filled={saved} className='w-4 h-4' />
      </button>
    </div>
  )
}

// Grey placeholder cards shown while products load
export function ProductSkeletons({ count }) {
  return Array.from({ length: count }, (_, index) => (
    <div key={index} className='animate-pulse' aria-hidden='true'>
      <div className='bg-gray-200 aspect-[4/5]'></div>
      <div className='h-3 bg-gray-200 mt-3 w-4/5'></div>
      <div className='h-3 bg-gray-200 mt-2 w-1/4'></div>
    </div>
  ))
}

export default ProductItem
