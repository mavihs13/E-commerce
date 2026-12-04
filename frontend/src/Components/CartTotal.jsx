import React, { useContext } from 'react'
import { ShopContext } from '../Context/ShopContext'
import { formatMoney } from '../utils/product'

// Subtotal, discount, delivery and total rows, for the cart and checkout summaries
function CartTotal() {
  const { currency, delivery_fee, getCartAmount, getDiscount, coupon } = useContext(ShopContext)
  const subtotal = getCartAmount()
  const discount = getDiscount()
  // No delivery is charged on an empty cart
  const shipping = subtotal === 0 ? 0 : delivery_fee

  return (
    <div>
      <dl className='flex flex-col gap-3 text-sm'>
        <div className='flex justify-between'>
          <dt className='text-muted'>Subtotal</dt>
          <dd>{currency}{formatMoney(subtotal)}</dd>
        </div>
        {discount > 0 && (
          <div className='flex justify-between text-accent'>
            <dt>Discount <span className='font-semibold'>({coupon.code})</span></dt>
            <dd className='font-medium'>−{currency}{formatMoney(discount)}</dd>
          </div>
        )}
        <div className='flex justify-between'>
          <dt className='text-muted'>Delivery</dt>
          <dd>{currency}{formatMoney(shipping)}</dd>
        </div>
        <div className='flex justify-between items-baseline border-t border-line pt-3 mt-1'>
          <dt className='font-semibold'>Total</dt>
          <dd className='text-lg font-semibold'>{currency}{formatMoney(subtotal - discount + shipping)}</dd>
        </div>
      </dl>
      {discount > 0 && (
        <p className='text-xs text-accent font-medium text-right mt-1'>You save {currency}{formatMoney(discount)}</p>
      )}
    </div>
  )
}

export default CartTotal
