import React, { useContext } from 'react'
import { ShopContext } from '../Context/ShopContext'
import Title from './Title'
import ProductItem, { ProductGrid } from './ProductItem'
import { isSoldOut } from '../utils/product'

// Other products of the same type; the one being viewed is left out
const RelatedProduct = ({ productId, category, subCategory }) => {
  const { products } = useContext(ShopContext)

  const relatedProducts = products
    .filter((item) => item._id !== productId && item.category === category && item.subCategory === subCategory)
    .slice(0, 4)

  if (relatedProducts.length === 0) return null

  return (
    <section className='mt-24'>
      <Title title='You may also like' className='mb-8' />
      <ProductGrid>
        {relatedProducts.map((item) => (
          <ProductItem key={item._id} id={item._id} name={item.name} price={item.price} image={item.image} rating={item.ratingAvg} reviews={item.ratingCount} soldOut={isSoldOut(item)} />
        ))}
      </ProductGrid>
    </section>
  )
}

export default RelatedProduct
