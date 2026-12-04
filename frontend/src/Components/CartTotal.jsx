import React, { useContext } from 'react'
import { ShopContext } from '../Context/ShopContext'
import { formatMoney } from '../utils/product'

// Subtotal, delivery and total rows, for the cart and checkout summaries
function CartTotal() {
  const { currency, delivery_fee, getCartAmount } = useContext(ShopContext)
  const subtotal = getCartAmount()
  // No delivery is charged on an empty cart
  const shipping = subtotal === 0 ? 0 : delivery_fee

  return (
    <dl className='flex flex-col gap-3 text-sm'>
      <div className='flex justify-between'>
        <dt className='text-muted'>Subtotal</dt>
        <dd>{currency}{formatMoney(subtotal)}</dd>
      </div>
      <div className='flex justify-between'>
        <dt className='text-muted'>Delivery</dt>
        <dd>{currency}{formatMoney(shipping)}</dd>
      </div>
      <div className='flex justify-between items-baseline border-t border-line pt-3 mt-1'>
        <dt className='font-semibold'>Total</dt>
        <dd className='text-lg font-semibold'>{currency}{formatMoney(subtotal + shipping)}</dd>
      </div>
    </dl>
  )
}

export default CartTotal
