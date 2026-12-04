import React, { useContext } from 'react';
import { ShopContext } from '../Context/ShopContext';
import Title from './Title';
import ProductItem, { ProductSkeletons } from './ProductItem';
import { isSoldOut } from '../utils/product';

function BestSeller() {
    const { products, productsLoaded } = useContext(ShopContext);

    // One full row on wide screens
    const bestSeller = products.filter((item) => item.bestSeller).slice(0, 5);

    if (productsLoaded && bestSeller.length === 0) return null;

    return (
        <div className='my-10'>
            <div className='text-center text-3xl py-8'>
                <Title text1={'BEST'} text2={'SELLER'} />
                <p className='w-3/4 m-auto text-xs sm:text-sm md:text-base text-gray-600'>
                    Shop our most-loved fashion pieces, chosen for their style, quality, and comfort.
                </p>
            </div>

            <div className='grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 gap-y-6'>
                {!productsLoaded && <ProductSkeletons count={5} />}
                {bestSeller.map((item) => (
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
    );
}

export default BestSeller;
