import React, { useContext, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ShopContext } from '../Context/ShopContext'
import RelatedProduct from '../Components/RelatedProduct'
import { isSoldOut } from '../utils/product'
import HeartIcon from '../Components/HeartIcon'

// Shown with "Only N left" when this few or fewer remain
const LOW_STOCK = 5

const DETAILS = [
  ['material', 'Material'],
  ['color', 'Colour'],
  ['fit', 'Fit'],
  ['occasion', 'Occasion'],
  ['care', 'Care'],
]

function ProductView({ product }) {
  const { currency, addToCart, wishlist, toggleWishlist } = useContext(ShopContext)
  const saved = wishlist.includes(product._id)
  const [image, setImage] = useState(product.image[0])
  const [size, setSize] = useState('')

  const selectedStock = size ? product.sizes.find((item) => item.size === size)?.stock ?? 0 : 0
  const soldOut = isSoldOut(product)
  const details = DETAILS.filter(([key]) => product[key]).map(([key, label]) => [label, product[key]])

  return (
    <div className='border-t-2 pt-6'>

      <nav className='text-xs text-gray-500 mb-6' aria-label='Breadcrumb'>
        <Link to='/' className='hover:text-black'>Home</Link>
        <span className='mx-2'>/</span>
        <Link to='/collection' className='hover:text-black'>Collection</Link>
        <span className='mx-2'>/</span>
        <span>{product.category}</span>
        <span className='mx-2'>/</span>
        <span>{product.subCategory}</span>
      </nav>

      <div className='flex gap-12 flex-col sm:flex-row'>

        {/*------------Product images------------*/}
        <div className='flex-1 flex flex-col-reverse gap-3 sm:flex-row'>
          <div className='flex sm:flex-col gap-2 sm:gap-3 overflow-auto sm:w-[18.7%] w-full'>
            {product.image.map((item, index) => (
              <button
                type='button'
                key={index}
                onClick={() => setImage(item)}
                className={`w-[24%] sm:w-full flex-shrink-0 cursor-pointer border ${item === image ? 'border-black' : 'border-transparent'}`}
                aria-label={`Show image ${index + 1}`}
              >
                <img src={item} alt='' className='w-full' />
              </button>
            ))}
          </div>
          <div className='w-full sm:w-[80%] bg-gray-100'>
            <img className='w-full h-auto' src={image} alt={product.name} />
          </div>
        </div>

        {/*---------Product details---------*/}
        <div className='flex-1'>
          <h1 className='font-medium text-2xl mt-2'>{product.name}</h1>
          <p className='mt-5 text-3xl font-medium'>{currency}{product.price}</p>
          <p className='mt-5 text-gray-500 md:w-4/5 whitespace-pre-line'>{product.description}</p>

          <div className='flex flex-col gap-4 my-8'>
            <p>Select Size</p>
            <div className='flex flex-wrap gap-2'>
              {product.sizes.map((item) => (
                <button
                  type='button'
                  key={item.size}
                  onClick={() => setSize(item.size)}
                  disabled={item.stock === 0}
                  aria-pressed={item.size === size}
                  title={item.stock === 0 ? 'Sold out' : undefined}
                  className={`min-w-12 border py-2 px-4 transition-colors ${
                    item.stock === 0
                      ? 'bg-gray-50 border-gray-200 text-gray-400 line-through cursor-not-allowed'
                      : item.size === size
                        ? 'bg-black border-black text-white cursor-pointer'
                        : 'bg-gray-100 border-gray-200 hover:border-black cursor-pointer'
                  }`}
                >
                  {item.size}
                </button>
              ))}
            </div>
            <p className='text-sm min-h-5'>
              {selectedStock > 0 && selectedStock <= LOW_STOCK && (
                <span className='text-red-600'>Only {selectedStock} left in this size</span>
              )}
              {!soldOut && product.sizes.some((item) => item.stock === 0) && !size && (
                <span className='text-gray-400'>Crossed-out sizes are sold out</span>
              )}
            </p>
          </div>

          <div className='flex flex-wrap gap-3'>
            <button
              onClick={() => addToCart(product._id, size)}
              disabled={soldOut}
              className='bg-black text-white py-3 px-8 text-sm active:bg-gray-700 cursor-pointer disabled:bg-gray-400 disabled:cursor-not-allowed'
            >
              {soldOut ? 'SOLD OUT' : 'ADD TO CART'}
            </button>
            <button
              type='button'
              onClick={() => toggleWishlist(product._id)}
              aria-pressed={saved}
              className='border border-gray-300 hover:border-black py-3 px-5 text-sm flex items-center gap-2 cursor-pointer'
            >
              <HeartIcon filled={saved} className={`w-4 h-4 ${saved ? 'text-red-500' : ''}`} />
              {saved ? 'SAVED' : 'WISHLIST'}
            </button>
          </div>

          <hr className='mt-8 sm:w-4/5' />

          <div className='text-sm text-gray-500 mt-5 flex flex-col gap-1'>
            <p>100% original product.</p>
            <p>Cash on delivery is available on this product.</p>
            <p>Easy return and exchange policy within 10 days.</p>
          </div>
        </div>
      </div>

      {/*-----------Product details section-----------*/}
      {details.length > 0 && (
        <div className='mt-20'>
          <p className='border border-b-0 inline-block px-5 py-3 text-sm font-medium'>Product details</p>
          <dl className='grid grid-cols-[max-content_1fr] gap-x-8 gap-y-3 border px-6 py-6 text-sm text-gray-500'>
            {details.map(([label, value]) => (
              <React.Fragment key={label}>
                <dt className='font-medium text-gray-700'>{label}</dt>
                <dd className='whitespace-pre-line'>{value}</dd>
              </React.Fragment>
            ))}
          </dl>
        </div>
      )}

      <RelatedProduct productId={product._id} category={product.category} subCategory={product.subCategory} />
    </div>
  )
}

function Product() {
  const { productId } = useParams()
  const { products, productsLoaded } = useContext(ShopContext)
  const product = products.find((item) => item._id === productId)

  if (product) return <ProductView key={product._id} product={product} />

  if (!productsLoaded) {
    return (
      <div className='border-t-2 pt-10 flex flex-col sm:flex-row gap-12 animate-pulse' aria-hidden='true'>
        <div className='flex-1 bg-gray-200 aspect-[4/5]'></div>
        <div className='flex-1 flex flex-col gap-4'>
          <div className='h-7 bg-gray-200 w-3/4'></div>
          <div className='h-8 bg-gray-200 w-1/4'></div>
          <div className='h-20 bg-gray-200 w-4/5'></div>
        </div>
      </div>
    )
  }

  return (
    <div className='border-t-2 py-24 text-center'>
      <p className='text-2xl mb-3'>This product is no longer available</p>
      <p className='text-gray-500 mb-8'>It may have been removed from the store.</p>
      <Link to='/collection' className='bg-black text-white text-sm px-8 py-3'>BROWSE THE COLLECTION</Link>
    </div>
  )
}

export default Product
