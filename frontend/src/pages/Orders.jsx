import React, { useContext, useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ShopContext } from '../Context/ShopContext'
import Title from '../Components/Title'
import axios from 'axios'
import { toast } from 'react-toastify'

// Dot colour for each order status
const STATUS_COLOURS = {
  'Order Placed': 'bg-gray-400',
  'Packing': 'bg-yellow-400',
  'Shipped': 'bg-blue-500',
  'Out for delivery': 'bg-orange-500',
  'Delivered': 'bg-green-500',
}

function Orders() {
  const { backendUrl, token, currency } = useContext(ShopContext)
  const [orderData, setOrderData] = useState([])
  const [loading, setLoading] = useState(true)

  const loadOrders = async () => {
    if (!token) return
    try {
      const response = await axios.post(backendUrl + '/api/order/userOrders', {}, { headers: { token } })
      if (response.data.success) {
        // One row per item, newest order first
        const items = response.data.orders.flatMap((order) =>
          order.items.map((item) => ({
            ...item,
            orderId: order._id,
            status: order.status,
            payment: order.payment,
            paymentMethod: order.paymentMethod,
            date: order.date,
          })),
        )
        setOrderData(items.reverse())
      } else {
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

  const heading = (
    <div className='text-2xl'>
      <Title text1={'MY'} text2={'ORDERS'} />
    </div>
  )

  if (!token) {
    return (
      <div className='border-t pt-16'>
        {heading}
        <div className='py-20 text-center'>
          <p className='text-gray-500 mb-8'>Log in to see your orders.</p>
          <Link to='/login' className='bg-black text-white text-sm px-8 py-3'>LOG IN</Link>
        </div>
      </div>
    )
  }

  return (
    <div className='border-t pt-16'>
      {heading}

      {loading && orderData.length === 0 && <p className='py-20 text-center text-gray-500'>Loading your orders…</p>}

      {!loading && orderData.length === 0 && (
        <div className='py-20 text-center'>
          <p className='text-xl mb-2'>No orders yet</p>
          <p className='text-gray-500 mb-8'>When you place an order it will show up here.</p>
          <Link to='/collection' className='bg-black text-white text-sm px-8 py-3'>START SHOPPING</Link>
        </div>
      )}

      <div>
        {orderData.map((item) => (
          <div key={`${item.orderId}-${item._id}-${item.size}`} className='py-4 border-t border-b text-gray-700 flex flex-col md:flex-row md:items-center md:justify-between gap-4'>
            <div className='flex items-start gap-6 text-sm'>
              <img className='w-16 sm:w-20 bg-gray-100' src={item.image[0]} alt='' />
              <div>
                <p className='sm:text-base font-medium'>{item.name}</p>
                <div className='flex flex-wrap items-center gap-x-3 mt-2 text-base text-gray-700'>
                  <p>{currency}{item.price}</p>
                  <p>Quantity: {item.quantity}</p>
                  <p>Size: {item.size}</p>
                </div>
                <p className='mt-2'>Date: <span className='text-gray-400'>{new Date(item.date).toDateString()}</span></p>
                <p className='mt-1'>
                  Payment: <span className='text-gray-400'>{item.paymentMethod}{item.paymentMethod !== 'COD' && !item.payment ? ' (awaiting payment)' : ''}</span>
                </p>
              </div>
            </div>
            <div className='md:w-1/2 flex justify-between items-center'>
              <div className='flex items-center gap-2'>
                <p className={`min-w-2 h-2 rounded-full ${STATUS_COLOURS[item.status] || 'bg-gray-400'}`}></p>
                <p className='text-sm md:text-base'>{item.status}</p>
              </div>
              <button onClick={() => { setLoading(true); loadOrders() }} disabled={loading} className='border px-4 py-2 text-sm font-medium rounded-sm cursor-pointer disabled:opacity-50'>
                {loading ? 'Checking…' : 'Track Order'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default Orders
