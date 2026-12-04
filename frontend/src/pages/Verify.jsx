import React, { useContext, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'react-toastify'
import { ShopContext } from '../Context/ShopContext'

// Where Stripe sends customers back after checkout. The server asks Stripe whether the
// order was paid; Stripe's webhook also records it, even if this page never loads.
function Verify() {
  const { navigate, token, setCartItems, backendUrl } = useContext(ShopContext)
  const [searchParams] = useSearchParams()
  const orderId = searchParams.get('orderId')
  const [problem, setProblem] = useState(null)
  // React runs effects twice in development; check each payment once
  const checked = useRef(false)

  useEffect(() => {
    if (!token || !orderId || checked.current) return
    checked.current = true

    const verifyPayment = async () => {
      try {
        const response = await axios.post(backendUrl + '/api/order/verifyStripe', { orderId }, { headers: { token } })
        if (response.data.success) {
          setCartItems({})
          toast.success('Payment received. Thank you for your order!')
          navigate('/orders', { replace: true })
        } else if (!response.data.authFailed) {
          toast.info(response.data.message === 'Payment was not completed' ? 'Payment cancelled. Your cart is as you left it.' : response.data.message)
          navigate('/cart', { replace: true })
        }
      } catch (error) {
        console.log(error)
        setProblem("We couldn't check your payment just now. If you paid, your order will show up in your orders shortly.")
      }
    }
    verifyPayment()
  }, [token, orderId, backendUrl, navigate, setCartItems])

  const message = !orderId
    ? 'This link is missing its order.'
    : !token
      ? 'Log in to finish checking your payment.'
      : problem

  return (
    <div className='py-12'>
      <div className='card max-w-lg mx-auto px-6 py-14 flex flex-col items-center text-center gap-4'>
        {message ? (
          <>
            <h1 className='text-gray-600 max-w-md'>{message}</h1>
            <Link to={token ? '/orders' : '/login'} className='btn btn-primary mt-2'>
              {token ? 'My orders' : 'Log in'}
            </Link>
          </>
        ) : (
          <>
            <span className='w-8 h-8 border-2 border-gray-300 border-t-ink rounded-full animate-spin' aria-hidden='true' />
            <p className='text-gray-600' role='status'>Confirming your payment…</p>
          </>
        )}
      </div>
    </div>
  )
}

export default Verify
