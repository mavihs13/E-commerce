import React, { useContext, useState } from 'react'
import { ShopContext } from '../Context/ShopContext'
import Title from './Title'
import ProductItem, { ProductGrid } from './ProductItem'
import { isSoldOut } from '../utils/product'
import { readRecentlyViewed, clearRecentlyViewed } from '../utils/recentlyViewed'

// Products this shopper opened lately, from this browser. excludeId leaves out the one
// being viewed. Shows nothing if there are none.
function RecentlyViewed({ excludeId, className = 'mt-24' }) {
  const { products } = useContext(ShopContext)
  // Read once when the section appears, so it doesn't jump while the shopper browses
  const [ids, setIds] = useState(readRecentlyViewed)

  const viewed = ids
    .filter((id) => id !== excludeId)
    .map((id) => products.find((item) => item._id === id))
    .filter(Boolean)
    .slice(0, 4)
  if (viewed.length === 0) return null

  const clear = () => {
    clearRecentlyViewed()
    setIds([])
  }

  return (
    <section className={className}>
      <div className='flex items-end justify-between gap-4 mb-8'>
        <Title title='Recently viewed' />
        <button type='button' onClick={clear} className='text-sm text-muted hover:text-ink underline underline-offset-4 cursor-pointer py-1'>
          Clear
        </button>
      </div>
      <ProductGrid>
        {viewed.map((item) => (
          <ProductItem key={item._id} id={item._id} name={item.name} price={item.price} image={item.image} rating={item.ratingAvg} reviews={item.ratingCount} soldOut={isSoldOut(item)} />
        ))}
      </ProductGrid>
    </section>
  )
}

export default RecentlyViewed
