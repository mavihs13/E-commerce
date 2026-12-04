import React, { useContext } from 'react'
import { ShopContext } from '../Context/ShopContext'
import Title from './Title'
import ProductItem from './ProductItem'
import { isSoldOut } from '../utils/product'

// Other products of the same type; the one being viewed is left out
const RelatedProduct = ({ productId, category, subCategory }) => {
    const { products } = useContext(ShopContext)

    const relatedProducts = products
        .filter((item) => item._id !== productId && item.category === category && item.subCategory === subCategory)
        .slice(0, 5)

    if (relatedProducts.length === 0) return null

    return (
        <div className="my-24">
            <div className="text-center text-3xl py-2">
                <Title text1="RELATED" text2="PRODUCTS" />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 gap-y-6">
                {relatedProducts.map((item) => (
                    <ProductItem
                        key={item._id}
                        id={item._id}
                        name={item.name}
                        price={item.price}
                        image={item.image}
                        soldOut={isSoldOut(item)}
                    />
                ))}
            </div>
        </div>
    )
}

export default RelatedProduct
