import React, { useContext } from 'react'
import { Link } from 'react-router-dom'
import { ShopContext } from '../Context/ShopContext'
import Title from '../Components/Title'
import ProductItem from '../Components/ProductItem'
import { isSoldOut } from '../utils/product'

function Wishlist() {
  const { token, profile, products, productsLoaded, wishlist } = useContext(ShopContext)

  const heading = (
    <div className='text-2xl mb-6'>
      <Title text1={'MY'} text2={'WISHLIST'} />
    </div>
  )

  if (!token) {
    return (
      <div className='border-t pt-16'>
        {heading}
        <div className='py-20 text-center'>
          <p className='text-gray-500 mb-8'>Log in to see the items you've saved.</p>
          <Link to='/login' state={{ from: '/wishlist' }} className='bg-black text-white text-sm px-8 py-3'>LOG IN</Link>
        </div>
      </div>
    )
  }

  if (!profile || !productsLoaded) {
    return (
      <div className='border-t pt-16'>
        {heading}
        <p className='py-20 text-center text-gray-500'>Loading…</p>
      </div>
    )
  }

  // Newest saved first; products since removed from the store are left out
  const items = [...wishlist].reverse().map((id) => products.find((product) => product._id === id)).filter(Boolean)

  return (
    <div className='border-t pt-16 pb-10'>
      {heading}
      {items.length === 0 ? (
        <div className='py-20 text-center'>
          <p className='text-xl mb-2'>Your wishlist is empty</p>
          <p className='text-gray-500 mb-8'>Tap the heart on any product to save it here.</p>
          <Link to='/collection' className='bg-black text-white text-sm px-8 py-3'>BROWSE THE COLLECTION</Link>
        </div>
      ) : (
        <div className='grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 gap-y-6'>
          {items.map((item) => (
            <ProductItem key={item._id} id={item._id} image={item.image} name={item.name} price={item.price} soldOut={isSoldOut(item)} />
          ))}
        </div>
      )}
    </div>
  )
}

export default Wishlist
