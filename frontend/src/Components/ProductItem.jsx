import React, {useContext} from 'react'
import { ShopContext } from '../Context/ShopContext'
import { Link } from 'react-router-dom'

function ProductItem({id,image,name,price,soldOut }) {
    const {currency}=useContext(ShopContext)
  return (
    <Link className='text-gray-700 cursor-pointer' to={`/product/${id}`}>
        <div className='overflow-hidden relative'>
            <img src={image[0]} alt={name} className={`hover:scale-110 transition ease-in-out ${soldOut ? 'opacity-60' : ''}`}/>
            {soldOut && (
              <span className='absolute top-2 left-2 bg-white/90 text-xs px-2 py-1 tracking-wide'>SOLD OUT</span>
            )}

        </div>
        <p className='pt-3 text-sm'>{name}</p>
        <p className='text-sm font-medium'>{currency}{price}</p>

    </Link>
  )
}

export default ProductItem
