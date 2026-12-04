import React, { useContext, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import axios from 'axios'
import { ShopContext } from '../Context/ShopContext'
import { couponSummary } from '../utils/coupons'
import { formatMoney } from '../utils/product'
import { TagIcon } from './Icons'

// Enter a discount code, or pick one of the store's offers. Not a <form>, because the
// checkout page is one form already: Enter in the box applies the code instead.
function CouponField() {
  const { backendUrl, token, currency, coupon, applyCoupon, removeCoupon, getCartAmount } = useContext(ShopContext)
  const location = useLocation()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [offers, setOffers] = useState([])

  useEffect(() => {
    let current = true
    axios.get(backendUrl + '/api/coupon/offers')
      .then(({ data }) => { if (current && data.success) setOffers(data.offers) })
      .catch((err) => console.log(err))
    return () => { current = false }
  }, [backendUrl])

  const apply = async (value) => {
    if (!value.trim()) return setError('Enter a code')
    setBusy(true)
    setError('')
    const result = await applyCoupon(value)
    setBusy(false)
    if (result.success) setCode('')
    else setError(result.message.replace(/^\w+: /, ''))
  }

  const subtotal = getCartAmount()

  if (coupon) {
    const short = coupon.minOrder > subtotal ? coupon.minOrder - subtotal : 0
    return (
      <div className='rounded-xl border border-dashed border-accent/50 bg-accent-soft/60 px-4 py-3 text-sm'>
        <div className='flex items-start gap-3'>
          <TagIcon className='w-5 h-5 text-accent mt-0.5 shrink-0' />
          <div className='flex-1 min-w-0'>
            <p className='font-semibold'>{coupon.code} applied</p>
            <p className='text-gray-600'>{coupon.description || couponSummary(coupon, currency)}</p>
            {short > 0 && (
              <p className='text-accent font-medium mt-1'>Add {currency}{formatMoney(short)} more to use this code.</p>
            )}
          </div>
          <button type='button' onClick={removeCoupon} className='text-sm font-medium underline underline-offset-4 cursor-pointer py-1'>
            Remove
          </button>
        </div>
      </div>
    )
  }

  if (!token) {
    return (
      <div className='text-sm'>
        <p className='text-gray-600'>
          Have a discount code?{' '}
          <Link to='/login' state={{ from: location.pathname }} className='link'>Log in</Link> to use it.
        </p>
        {offers.length > 0 && (
          <p className='text-muted mt-1'>
            Offers: {offers.map((offer) => `${offer.code} (${offer.description || couponSummary(offer, currency)})`).join(', ')}
          </p>
        )}
      </div>
    )
  }

  return (
    <div className='text-sm'>
      <label htmlFor='coupon-code' className='label block mb-1.5'>Discount code</label>
      <div className='flex gap-2'>
        <input
          id='coupon-code'
          value={code}
          onChange={(e) => { setCode(e.target.value.toUpperCase()); setError('') }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); apply(code) } }}
          className='field flex-1 min-w-0 uppercase'
          placeholder='Enter code'
          autoComplete='off'
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'coupon-error' : undefined}
        />
        <button type='button' onClick={() => apply(code)} disabled={busy} className='btn btn-outline'>
          {busy ? 'Checking…' : 'Apply'}
        </button>
      </div>
      <p id='coupon-error' className='text-red-700 mt-1.5 empty:hidden' role='alert'>{error}</p>

      {offers.length > 0 && (
        <ul className='mt-3 flex flex-col gap-2' aria-label='Offers'>
          {offers.map((offer) => (
            <li key={offer.code} className='flex items-center gap-3 rounded-xl bg-sand/70 px-3 py-2.5'>
              <TagIcon className='w-4 h-4 text-accent shrink-0' />
              <span className='flex-1 min-w-0'>
                <span className='font-semibold tracking-wide'>{offer.code}</span>
                <span className='block text-xs text-gray-600'>{offer.description || couponSummary(offer, currency)}</span>
              </span>
              <button
                type='button'
                onClick={() => apply(offer.code)}
                disabled={busy}
                className='text-sm font-semibold text-accent hover:underline underline-offset-4 cursor-pointer py-1 disabled:opacity-50'
                aria-label={`Apply code ${offer.code}`}
              >
                Apply
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default CouponField
