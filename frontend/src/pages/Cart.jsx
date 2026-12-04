import React, { useContext } from 'react'
import { Link } from 'react-router-dom'
import { ShopContext } from '../Context/ShopContext'
import Title from '../Components/Title'
import CartTotal from '../Components/CartTotal'
import CouponField from '../Components/CouponField'
import EmptyState from '../Components/EmptyState'
import { TrashIcon, ShieldIcon, ReturnIcon } from '../Components/Icons'
import { formatMoney } from '../utils/product'
import { RETURN_DAYS } from '../utils/store'

function QuantityStepper({ quantity, stock, onChange }) {
  const button = 'w-9 h-9 flex items-center justify-center rounded-full text-lg cursor-pointer hover:bg-sand disabled:text-gray-300 disabled:cursor-not-allowed disabled:hover:bg-transparent'
  return (
    <div className='inline-flex items-center rounded-full border border-gray-300 bg-white'>
      <button type='button' className={button} onClick={() => onChange(quantity - 1)} disabled={quantity <= 1} aria-label='One less'>−</button>
      <span className='w-9 text-center text-sm font-medium' aria-live='polite'>{quantity}</span>
      <button type='button' className={button} onClick={() => onChange(quantity + 1)} disabled={quantity >= stock} aria-label='One more'>+</button>
    </div>
  )
}

const Cart = () => {
  const { products, productsLoaded, currency, cartItems, updateQuantity, getStock, navigate, getCartCount } = useContext(ShopContext)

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
      <div className='pt-10'>
        <Title as='h1' size='page' title='Your cart' />
        {productsLoaded ? (
          <EmptyState title='Your cart is empty' text='Pick a size on any product and add it here.'>
            <Link to='/collection' className='btn btn-primary'>Continue shopping</Link>
          </EmptyState>
        ) : (
          <p className='py-20 text-center text-muted'>Loading…</p>
        )}
      </div>
    )
  }

  const count = getCartCount()

  return (
    <div className='pt-10'>
      <Title as='h1' size='page' title='Your cart' subtitle={`${count} item${count === 1 ? '' : 's'}`} />

      <div className='mt-8 grid gap-8 lg:grid-cols-[1fr_24rem] items-start'>
        <ul className='card divide-y divide-line'>
          {lines.map(({ product, size, quantity, stock }) => (
            <li key={`${product._id}-${size}`} className='flex gap-4 sm:gap-5 p-4 sm:p-5'>
              <Link to={`/product/${product._id}`} className='shrink-0'>
                <img className='w-20 sm:w-24 aspect-4/5 object-cover rounded-lg bg-gray-100' src={product.image[0]} alt={product.name} />
              </Link>
              <div className='flex-1 min-w-0 flex flex-col gap-2'>
                <div className='flex justify-between gap-3'>
                  <div className='min-w-0'>
                    <Link to={`/product/${product._id}`} className='font-medium hover:underline underline-offset-4 line-clamp-2'>{product.name}</Link>
                    <p className='text-sm text-muted mt-1'>Size {size} · {currency}{product.price} each</p>
                  </div>
                  <p className='font-semibold whitespace-nowrap'>{currency}{formatMoney(product.price * quantity)}</p>
                </div>
                {quantity > stock && (
                  <p className='text-sm text-red-700'>
                    {stock === 0 ? 'Sold out: remove it to check out' : `Only ${stock} left: lower the quantity to check out`}
                  </p>
                )}
                <div className='mt-auto flex items-center justify-between gap-3'>
                  <QuantityStepper quantity={quantity} stock={stock} onChange={(next) => updateQuantity(product._id, size, next)} />
                  <button
                    type='button'
                    onClick={() => updateQuantity(product._id, size, 0)}
                    className='flex items-center gap-1.5 text-sm text-muted hover:text-red-700 cursor-pointer p-2 -mr-2'
                    aria-label={`Remove ${product.name}, size ${size}`}
                  >
                    <TrashIcon className='w-4 h-4' /> <span className='hidden sm:inline'>Remove</span>
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>

        <aside className='card p-6 lg:sticky lg:top-24'>
          <h2 className='font-display text-xl mb-5'>Order summary</h2>
          <div className='mb-6'><CouponField /></div>
          <CartTotal />
          <button
            onClick={() => navigate('/placeorder')}
            disabled={tooMany}
            className='btn btn-primary w-full mt-6 py-3.5'
          >
            Proceed to checkout
          </button>
          {tooMany && <p className='text-sm text-red-700 mt-3'>Fix the items marked in red to check out.</p>}
          <ul className='mt-6 flex flex-col gap-2 text-xs text-muted'>
            <li className='flex items-center gap-2'><ShieldIcon className='w-4 h-4' /> Secure payment, or pay on delivery</li>
            <li className='flex items-center gap-2'><ReturnIcon className='w-4 h-4' /> Return within {RETURN_DAYS} days of delivery</li>
          </ul>
        </aside>
      </div>
    </div>
  )
}

export default Cart
