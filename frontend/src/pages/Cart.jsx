import React, { useContext } from 'react'
import { Link } from 'react-router-dom'
import { ShopContext } from '../Context/ShopContext'
import Title from '../Components/Title'
import { assets } from '../assets/assets'
import CartTotal from '../Components/CartTotal'
import { formatMoney } from '../utils/product'

function QuantityStepper({ quantity, stock, onChange }) {
  const button = 'w-9 h-9 flex items-center justify-center text-lg cursor-pointer hover:bg-gray-100 disabled:text-gray-300 disabled:cursor-not-allowed disabled:hover:bg-transparent'
  return (
    <div className='inline-flex items-center border border-gray-300 justify-self-start'>
      <button type='button' className={button} onClick={() => onChange(quantity - 1)} disabled={quantity <= 1} aria-label='One less'>−</button>
      <span className='w-9 text-center text-sm' aria-live='polite'>{quantity}</span>
      <button type='button' className={button} onClick={() => onChange(quantity + 1)} disabled={quantity >= stock} aria-label='One more'>+</button>
    </div>
  )
}

const Cart = () => {
  const { products, productsLoaded, currency, cartItems, updateQuantity, getStock, navigate } = useContext(ShopContext)

  // One line per product and size in the cart. Products still loading,
  // or removed from the store, are left out.
  const lines = Object.entries(cartItems).flatMap(([productId, sizes]) =>
    Object.entries(sizes)
      .filter(([, quantity]) => quantity > 0)
      .map(([size, quantity]) => ({
        product: products.find((item) => item._id === productId),
        size,
        quantity,
        stock: getStock(productId, size),
      }))
      .filter((line) => line.product),
  )
  const tooMany = lines.some((line) => line.quantity > line.stock)

  if (lines.length === 0) {
    return (
      <div className='border-t pt-14'>
        <div className='text-2xl mb-3'>
          <Title text1={'YOUR'} text2={'CART'} />
        </div>
        <div className='py-20 text-center'>
          {productsLoaded ? (
            <>
              <p className='text-xl mb-2'>Your cart is empty</p>
              <p className='text-gray-500 mb-8'>Pick a size on any product and add it here.</p>
              <Link to='/collection' className='bg-black text-white text-sm px-8 py-3'>CONTINUE SHOPPING</Link>
            </>
          ) : (
            <p className='text-gray-500'>Loading…</p>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className='border-t pt-14'>
      <div className='text-2xl mb-3'>
        <Title text1={'YOUR'} text2={'CART'} />
      </div>

      <div className='hidden sm:grid grid-cols-[1fr_9rem_7rem_2.5rem] gap-4 text-xs text-gray-500 border-b pb-2'>
        <p>PRODUCT</p>
        <p>QUANTITY</p>
        <p className='text-right'>TOTAL</p>
        <span></span>
      </div>

      {lines.map(({ product, size, quantity, stock }) => (
        <div
          key={`${product._id}-${size}`}
          className='py-4 border-b text-gray-700 grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_9rem_7rem_2.5rem] items-center gap-x-4 gap-y-3'
        >
          <div className='flex items-start gap-4 sm:gap-6 col-span-2 sm:col-span-1'>
            <Link to={`/product/${product._id}`} className='flex-shrink-0'>
              <img className='w-16 sm:w-20 bg-gray-100' src={product.image[0]} alt={product.name} />
            </Link>
            <div>
              <Link to={`/product/${product._id}`} className='text-sm sm:text-lg font-medium hover:underline'>{product.name}</Link>
              <div className='flex items-center gap-4 mt-2 text-sm'>
                <p>{currency}{product.price}</p>
                <p className='px-2 py-0.5 border bg-slate-50'>{size}</p>
              </div>
              {quantity > stock && (
                <p className='text-sm text-red-600 mt-2'>
                  {stock === 0 ? 'Sold out: remove it to check out' : `Only ${stock} left: lower the quantity to check out`}
                </p>
              )}
            </div>
          </div>

          <QuantityStepper
            quantity={quantity}
            stock={stock}
            onChange={(next) => updateQuantity(product._id, size, next)}
          />

          <p className='text-right font-medium hidden sm:block'>{currency}{formatMoney(product.price * quantity)}</p>

          <button
            type='button'
            onClick={() => updateQuantity(product._id, size, 0)}
            className='justify-self-end p-2 cursor-pointer hover:bg-gray-100'
            aria-label={`Remove ${product.name}, size ${size}`}
          >
            <img className='w-4 sm:w-5' src={assets.bin_icon} alt='' />
          </button>
        </div>
      ))}

      <div className='flex justify-end my-20'>
        <div className='w-full sm:w-[450px]'>
          <CartTotal />
          <div className='w-full text-end'>
            <button
              onClick={() => navigate('/placeorder')}
              disabled={tooMany}
              className='bg-black text-white text-sm mt-8 px-8 py-3 cursor-pointer disabled:bg-gray-400 disabled:cursor-not-allowed'
            >
              PROCEED TO CHECKOUT
            </button>
            {tooMany && <p className='text-sm text-red-600 mt-2'>Fix the items marked in red to check out.</p>}
          </div>
        </div>
      </div>
    </div>
  )
}

export default Cart
