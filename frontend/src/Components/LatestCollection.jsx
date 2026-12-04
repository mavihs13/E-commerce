import React, { useContext } from 'react'
import { Link } from 'react-router-dom'
import { ShopContext } from '../Context/ShopContext'
import Title from './Title'
import ProductItem, { ProductGrid, ProductSkeletons } from './ProductItem'
import { isSoldOut } from '../utils/product'
import { ArrowRightIcon } from './Icons'

const LatestCollection = () => {
  const { products, productsLoaded } = useContext(ShopContext)
  const latestProducts = products.slice(0, 8)

  return (
    <section className='mt-20'>
      <div className='flex flex-wrap items-end justify-between gap-4 mb-8'>
        <Title eyebrow='Just in' title='Latest arrivals' subtitle='New styles added to the shop this season.' />
        <Link to='/collection?sort=newest' className='btn btn-outline btn-sm'>
          View all <ArrowRightIcon className='w-3.5 h-3.5' />
        </Link>
      </div>

      <ProductGrid>
        {!productsLoaded && <ProductSkeletons count={8} />}
        {latestProducts.map((item) => (
          <ProductItem key={item._id} id={item._id} image={item.image} name={item.name} price={item.price} rating={item.ratingAvg} reviews={item.ratingCount} soldOut={isSoldOut(item)} />
        ))}
      </ProductGrid>
    </section>
  )
}

export default LatestCollection
