import React, { useContext } from 'react'
import { ShopContext } from '../Context/ShopContext'
import Title from './Title'
import ProductItem, { ProductSkeletons } from './ProductItem'
import { isSoldOut } from '../utils/product'

const LatestCollection = () => {
  const { products, productsLoaded } = useContext(ShopContext)
  const latestProducts = products.slice(0, 10)

  return (
    <div className='my-10'>
      <div className='text-center py-8 text-3xl'>
        <Title text1={'LATEST'} text2={'COLLECTION'} />
        <p className='w-3/4 m-auto text-xs sm:text-sm md:text-base text-gray-600'>
          Explore our latest collection of stylish, comfortable, and trend-setting fashion essentials.
        </p>
      </div>

      <div className='grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 gap-y-6'>
        {!productsLoaded && <ProductSkeletons count={10} />}
        {latestProducts.map((item) => (
          <ProductItem
            key={item._id}
            id={item._id}
            image={item.image}
            name={item.name}
            price={item.price}
            soldOut={isSoldOut(item)}
          />
        ))}
      </div>
    </div>
  )
}

export default LatestCollection
