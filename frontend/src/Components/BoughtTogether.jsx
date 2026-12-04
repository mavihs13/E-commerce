import React, { useContext, useEffect, useState } from 'react'
import axios from 'axios'
import { ShopContext } from '../Context/ShopContext'
import Title from './Title'
import ProductItem, { ProductGrid } from './ProductItem'
import { isSoldOut } from '../utils/product'

// Products other customers ordered together with this one, from past orders.
// Shows nothing until someone has.
function BoughtTogether({ productId }) {
  const { backendUrl, products } = useContext(ShopContext)
  const [rows, setRows] = useState([])

  useEffect(() => {
    let current = true
    axios.get(backendUrl + '/api/product/together', { params: { productId } })
      .then(({ data }) => { if (current && data.success) setRows(data.products) })
      .catch((error) => console.log(error))
    return () => { current = false }
  }, [backendUrl, productId])

  const together = rows.map((row) => products.find((item) => item._id === row.productId)).filter(Boolean)
  if (together.length === 0) return null

  return (
    <section className='mt-24'>
      <Title title='Frequently bought together' subtitle='Customers who bought this also ordered these.' className='mb-8' />
      <ProductGrid>
        {together.map((item) => (
          <ProductItem key={item._id} id={item._id} name={item.name} price={item.price} image={item.image} rating={item.ratingAvg} reviews={item.ratingCount} soldOut={isSoldOut(item)} />
        ))}
      </ProductGrid>
    </section>
  )
}

export default BoughtTogether
