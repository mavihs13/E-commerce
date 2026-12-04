import React, { useContext } from 'react'
import { Link } from 'react-router-dom'
import { ShopContext } from '../Context/ShopContext'
import Title from '../Components/Title'
import EmptyState from '../Components/EmptyState'
import ProductItem, { ProductGrid } from '../Components/ProductItem'
import { isSoldOut } from '../utils/product'

function Wishlist() {
  const { token, profile, products, productsLoaded, wishlist } = useContext(ShopContext)

  const heading = <Title as='h1' size='page' title='Wishlist' />

  if (!token) {
    return (
      <div className='pt-10'>
        {heading}
        <EmptyState title='Save what you love' text="Log in to see the items you've saved.">
          <Link to='/login' state={{ from: '/wishlist' }} className='btn btn-primary'>Log in</Link>
        </EmptyState>
      </div>
    )
  }

  if (!profile || !productsLoaded) {
    return (
      <div className='pt-10'>
        {heading}
        <p className='py-20 text-center text-muted'>Loading…</p>
      </div>
    )
  }

  // Newest saved first; products since removed from the store are left out
  const items = [...wishlist].reverse().map((id) => products.find((product) => product._id === id)).filter(Boolean)

  return (
    <div className='pt-10'>
      <Title as='h1' size='page' title='Wishlist' subtitle={items.length ? `${items.length} saved item${items.length === 1 ? '' : 's'}` : null} />
      {items.length === 0 ? (
        <EmptyState title='Your wishlist is empty' text='Tap the heart on any product to save it here.'>
          <Link to='/collection' className='btn btn-primary'>Browse the shop</Link>
        </EmptyState>
      ) : (
        <ProductGrid className='mt-8'>
          {items.map((item) => (
            <ProductItem key={item._id} id={item._id} image={item.image} name={item.name} price={item.price} rating={item.ratingAvg} reviews={item.ratingCount} soldOut={isSoldOut(item)} />
          ))}
        </ProductGrid>
      )}
    </div>
  )
}

export default Wishlist
