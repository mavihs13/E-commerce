import React, { useContext, useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ShopContext } from '../Context/ShopContext'
import Title from '../Components/Title'
import axios from 'axios'
import { toast } from 'react-toastify'
import {
  FULFILMENT_STEPS, STEP_LABELS, STATUS_BADGES, orderNumber, formatDate, reachedAt, awaitingPayment, paymentLabel, refundText,
} from '../utils/orders'

const RETURN_REASONS = ["Doesn't fit", 'Damaged or faulty', 'Not as described', 'Wrong item sent', 'Changed my mind']

// Delivery progress: dots joined by a line on wider screens, a list on phones
function Timeline({ order }) {
  // A return starts after delivery, so all delivery steps count as done
  const shownStatus = ['Return requested', 'Returned'].includes(order.status) ? 'Delivered' : order.status
  const current = FULFILMENT_STEPS.indexOf(shownStatus)

  return (
    <ol className='grid gap-3 sm:grid-cols-5 sm:gap-0' aria-label='Delivery progress'>
      {FULFILMENT_STEPS.map((step, index) => {
        const done = index <= current
        const at = done ? reachedAt(order, step) : null
        return (
          <li key={step} className='flex sm:flex-col gap-3 sm:gap-2' aria-current={index === current ? 'step' : undefined}>
            <div className='flex items-center sm:w-full'>
              <span className={`w-3 h-3 rounded-full shrink-0 ${done ? 'bg-black' : 'border-2 border-gray-300 bg-white'} ${index === current ? 'ring-4 ring-gray-200' : ''}`} />
              {index < FULFILMENT_STEPS.length - 1 && (
                <span className={`hidden sm:block h-0.5 flex-1 ${index < current ? 'bg-black' : 'bg-gray-200'}`} />
              )}
            </div>
            <div className='text-xs sm:pr-2 -mt-0.5 sm:mt-0'>
              <p className={done ? 'text-gray-900 font-medium' : 'text-gray-400'}>{STEP_LABELS[step]}</p>
              {at && <p className='text-gray-500'>{formatDate(at, true)}</p>}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

// A grey box with a heading and a few lines, for cancelled orders, returns and payments
function Notice({ tone = 'gray', title, children }) {
  const tones = {
    gray: 'bg-gray-50 border-gray-200',
    red: 'bg-red-50 border-red-100',
    amber: 'bg-amber-50 border-amber-100',
  }
  return (
    <div className={`border px-4 py-3 text-sm ${tones[tone]}`}>
      <p className='font-medium text-gray-900'>{title}</p>
      <div className='text-gray-600 mt-1 flex flex-col gap-1'>{children}</div>
    </div>
  )
}

function OrderState({ order, currency }) {
  const refund = refundText(order.refund, currency)

  if (awaitingPayment(order)) {
    return (
      <Notice tone='amber' title='Waiting for payment'>
        <p>If you didn't finish paying, this order is removed automatically within 30 minutes and nothing is charged.</p>
      </Notice>
    )
  }

  if (order.status === 'Cancelled') {
    const at = reachedAt(order, 'Cancelled')
    return (
      <Notice tone='red' title={`Cancelled${at ? ` on ${formatDate(at)}` : ''}`}>
        {order.cancelledBy === 'store'
          ? <p>We're sorry, we had to cancel this order: {order.cancelReason}</p>
          : order.cancelReason && order.cancelReason !== 'Cancelled by the customer' && <p>Your reason: {order.cancelReason}</p>}
        {refund && <p>{refund}</p>}
      </Notice>
    )
  }

  const request = order.returnRequest
  return (
    <div className='flex flex-col gap-4'>
      <Timeline order={order} />
      {order.status === 'Return requested' && (
        <Notice tone='amber' title={`Return requested on ${formatDate(request.requestedAt)}`}>
          <p>Reason: {request.reason}</p>
          <p>We'll email you once we've reviewed it.</p>
        </Notice>
      )}
      {order.status === 'Returned' && (
        <Notice title='Returned'>
          {request?.note && <p>{request.note}</p>}
          {refund && <p>{refund}</p>}
        </Notice>
      )}
      {request?.status === 'rejected' && (
        <Notice title="Return not accepted">
          <p>{request.note || 'We could not accept the return of this order.'}</p>
        </Notice>
      )}
    </div>
  )
}

// Cancel and return buttons, each opening a short form under the order
function OrderActions({ order, onChanged }) {
  const { backendUrl, token } = useContext(ShopContext)
  const [open, setOpen] = useState(null) // 'cancel', 'return' or null
  const [reason, setReason] = useState('')
  const [details, setDetails] = useState('')
  const [busy, setBusy] = useState(false)

  if (!order.canCancel && !order.canReturn) return null

  const close = () => {
    setOpen(null)
    setReason('')
    setDetails('')
  }

  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    try {
      const body = open === 'cancel'
        ? { orderId: order._id, reason: details.trim() }
        : { orderId: order._id, reason: [reason, details.trim()].filter(Boolean).join(': ') }
      const { data } = await axios.post(`${backendUrl}/api/order/${open}`, body, { headers: { token } })
      if (data.success) {
        toast.success(data.message)
        close()
        onChanged(data.order)
      } else if (!data.authFailed) {
        toast.error(data.message)
      }
    } catch (error) {
      toast.error(error.message)
    } finally {
      setBusy(false)
    }
  }

  if (!open) {
    return (
      <div className='flex flex-wrap items-center gap-x-4 gap-y-2 text-sm'>
        {order.canCancel && (
          <button type='button' onClick={() => setOpen('cancel')} className='border px-4 py-2 cursor-pointer hover:border-black'>
            Cancel order
          </button>
        )}
        {order.canReturn && (
          <>
            <button type='button' onClick={() => setOpen('return')} className='border px-4 py-2 cursor-pointer hover:border-black'>
              Return items
            </button>
            <span className='text-gray-500'>Returns open until {formatDate(order.returnBy)}</span>
          </>
        )}
      </div>
    )
  }

  const cancelling = open === 'cancel'
  return (
    <form onSubmit={submit} className='border border-gray-200 px-4 py-4 flex flex-col gap-3 text-sm max-w-lg'>
      <p className='font-medium'>{cancelling ? 'Cancel this order?' : 'Return this order'}</p>
      {cancelling ? (
        <p className='text-gray-600'>
          {order.payment && order.paymentMethod !== 'COD'
            ? "The items go back on sale and we'll refund your payment in full."
            : 'The items go back on sale. Nothing has been charged.'}
        </p>
      ) : (
        <>
          <p className='text-gray-600'>The whole order is returned. Once we approve it, we'll arrange a pickup and refund you.</p>
          <label className='flex flex-col gap-1'>
            <span className='text-gray-500'>Reason</span>
            <select value={reason} onChange={(e) => setReason(e.target.value)} required className='border border-gray-300 rounded py-1.5 px-2'>
              <option value='' disabled>Choose a reason</option>
              {RETURN_REASONS.map((option) => <option key={option}>{option}</option>)}
            </select>
          </label>
        </>
      )}
      <label className='flex flex-col gap-1'>
        <span className='text-gray-500'>{cancelling ? 'Reason (optional)' : 'Details (optional)'}</span>
        <textarea value={details} onChange={(e) => setDetails(e.target.value)} rows={2} maxLength={300} className='border border-gray-300 rounded py-1.5 px-3' />
      </label>
      <div className='flex gap-2'>
        <button disabled={busy} className='bg-black text-white px-5 py-2 cursor-pointer disabled:bg-gray-500'>
          {busy ? 'Please wait…' : cancelling ? 'Cancel order' : 'Request return'}
        </button>
        <button type='button' onClick={close} className='border px-5 py-2 cursor-pointer'>
          {cancelling ? 'Keep order' : 'Back'}
        </button>
      </div>
    </form>
  )
}

function OrderCard({ order, currency, onChanged }) {
  return (
    <article className='border text-gray-700'>
      <header className='flex flex-wrap items-start justify-between gap-x-6 gap-y-2 px-4 sm:px-5 py-3 bg-gray-50 border-b text-sm'>
        <div className='flex flex-wrap gap-x-6 gap-y-1'>
          <p><span className='text-gray-500'>Order</span> <span className='font-medium'>#{orderNumber(order)}</span></p>
          <p><span className='text-gray-500'>Placed</span> {formatDate(order.date)}</p>
          <p><span className='text-gray-500'>Total</span> {currency}{Number(order.amount).toLocaleString('en-IN')}</p>
          <p className='text-gray-500'>{paymentLabel(order)}</p>
        </div>
        <span className={`text-xs px-2 py-1 ${STATUS_BADGES[order.status] || STATUS_BADGES['Order Placed']}`}>{order.status}</span>
      </header>

      <div className='px-4 sm:px-5 py-4 flex flex-col gap-5'>
        <ul className='flex flex-col gap-3'>
          {order.items.map((item) => (
            <li key={`${item._id}-${item.size}`} className='flex items-start gap-4 text-sm'>
              <Link to={`/product/${item._id}`} className='shrink-0'>
                <img className='w-14 sm:w-16 bg-gray-100' src={item.image?.[0]} alt='' />
              </Link>
              <div>
                <Link to={`/product/${item._id}`} className='font-medium hover:underline'>{item.name}</Link>
                <p className='text-gray-500 mt-1'>
                  {currency}{item.price} · Size {item.size} · Qty {item.quantity}
                </p>
              </div>
            </li>
          ))}
        </ul>

        <OrderState order={order} currency={currency} />
        <OrderActions order={order} onChanged={onChanged} />
      </div>
    </article>
  )
}

function Orders() {
  const { backendUrl, token, currency } = useContext(ShopContext)
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)

  const loadOrders = async () => {
    if (!token) return
    setLoading(true)
    try {
      const response = await axios.post(backendUrl + '/api/order/userOrders', {}, { headers: { token } })
      if (response.data.success) {
        setOrders(response.data.orders)
      } else if (!response.data.authFailed) {
        toast.error(response.data.message)
      }
    } catch (error) {
      console.log(error)
      toast.error(error.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadOrders()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  // Swap in an order the server sent back after a change
  const replaceOrder = (updated) => {
    if (!updated) return loadOrders()
    setOrders((current) => current.map((order) => (order._id === updated._id ? updated : order)))
  }

  const heading = (
    <div className='flex items-center justify-between gap-4 text-2xl'>
      <Title text1={'MY'} text2={'ORDERS'} />
      {token && orders.length > 0 && (
        <button type='button' onClick={loadOrders} disabled={loading} className='text-sm border px-4 py-2 cursor-pointer disabled:opacity-50 mb-3'>
          {loading ? 'Checking…' : 'Refresh'}
        </button>
      )}
    </div>
  )

  if (!token) {
    return (
      <div className='border-t pt-16'>
        {heading}
        <div className='py-20 text-center'>
          <p className='text-gray-500 mb-8'>Log in to see your orders.</p>
          <Link to='/login' state={{ from: '/orders' }} className='bg-black text-white text-sm px-8 py-3'>LOG IN</Link>
        </div>
      </div>
    )
  }

  return (
    <div className='border-t pt-16 pb-10'>
      {heading}

      {loading && orders.length === 0 && <p className='py-20 text-center text-gray-500'>Loading your orders…</p>}

      {!loading && orders.length === 0 && (
        <div className='py-20 text-center'>
          <p className='text-xl mb-2'>No orders yet</p>
          <p className='text-gray-500 mb-8'>When you place an order it will show up here.</p>
          <Link to='/collection' className='bg-black text-white text-sm px-8 py-3'>START SHOPPING</Link>
        </div>
      )}

      <div className='flex flex-col gap-6 mt-2'>
        {orders.map((order) => (
          <OrderCard key={order._id} order={order} currency={currency} onChanged={replaceOrder} />
        ))}
      </div>
    </div>
  )
}

export default Orders
