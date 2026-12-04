import React, { useContext } from 'react'
import { ShopContext } from '../Context/ShopContext'
import Title from './Title';
import { formatMoney } from '../utils/product';

function CartTotal() {
    const {currency,delivery_fee,getCartAmount}=useContext(ShopContext)
    const subtotal = getCartAmount()
    // No shipping is charged on an empty cart
    const shipping = subtotal === 0 ? 0 : delivery_fee

  return (
    <div className='w-full'>
        <div className='text-2xl'>
            <Title text1={'CART'} text2={'TOTALS'}/>
        </div>
        <div className='flex flex-col gap-2 mt-2 text-sm'>
            <div className='flex justify-between'>
                <p>Subtotal</p>
                <p>{currency} {formatMoney(subtotal)}</p>
            </div>
            <hr />
            <div className='flex justify-between'>
                <p>Shipping Fee</p>
                <p>{currency} {formatMoney(shipping)}</p>
            </div>
            <hr />
            <div className='flex justify-between'>
                <b>Total</b>
                <b>{currency} {formatMoney(subtotal + shipping)}</b>
            </div>
        </div>
    </div>
  )
}

export default CartTotal
