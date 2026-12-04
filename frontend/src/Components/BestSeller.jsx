import React, { useContext } from 'react'
import { ShopContext } from '../Context/ShopContext'
import Title from './Title'
import ProductItem, { ProductGrid, ProductSkeletons } from './ProductItem'
import { isSoldOut } from '../utils/product'

function BestSeller() {
  const { products, productsLoaded } = useContext(ShopContext)

  // One full row on wide screens
  const bestSeller = products.filter((item) => item.bestSeller).slice(0, 4)

  if (productsLoaded && bestSeller.length === 0) return null

  return (
    <section id='best-sellers' className='mt-20 scroll-mt-24'>
      <Title eyebrow='Customer favourites' title='Best sellers' subtitle='The pieces people come back for, again and again.' className='mb-8' />
      <ProductGrid>
        {!productsLoaded && <ProductSkeletons count={4} />}
        {bestSeller.map((item) => (
          <ProductItem key={item._id} id={item._id} image={item.image} name={item.name} price={item.price} rating={item.ratingAvg} reviews={item.ratingCount} soldOut={isSoldOut(item)} />
        ))}
      </ProductGrid>
    </section>
  )
}

export default BestSeller
