import React, {useContext} from 'react'
import { ShopContext } from '../Context/ShopContext'
import { Link } from 'react-router-dom'

function ProductItem({id,image,name,price,soldOut }) {
    const {currency}=useContext(ShopContext)
  return (
    <Link className='group text-gray-700 cursor-pointer' to={`/product/${id}`}>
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
