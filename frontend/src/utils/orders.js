// Order helpers shared by the orders page. The server decides what can be done with an
// order (canCancel, canReturn); these only describe it.

export const FULFILMENT_STEPS = ['Order Placed', 'Packing', 'Shipped', 'Out for delivery', 'Delivered']

export const STEP_LABELS = {
  'Order Placed': 'Placed',
  'Packing': 'Packing',
  'Shipped': 'Shipped',
  'Out for delivery': 'Out for delivery',
  'Delivered': 'Delivered',
}

// Short order number, the same one used in emails
export const orderNumber = (order) => String(order._id).slice(-8).toUpperCase()

export const formatDate = (value, withTime = false) =>
  new Date(value).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: withTime ? undefined : 'numeric',
    ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}),
  })

// When the order reached a status. Orders from before v2 have no history; their
// "Order Placed" time is the order date.
export const reachedAt = (order, status) => {
  const entry = [...(order.statusHistory || [])].reverse().find((item) => item.status === status)
  if (entry) return entry.at
  if (status === 'Order Placed') return order.date
  return null
}

export const awaitingPayment = (order) => order.paymentMethod !== 'COD' && !order.payment

export const paymentLabel = (order) => {
  if (order.paymentMethod === 'COD') return order.payment ? 'Cash on delivery (paid)' : 'Cash on delivery'
  return order.payment ? `Paid with ${order.paymentMethod}` : `${order.paymentMethod} (awaiting payment)`
}

export const STATUS_BADGES = {
  'Order Placed': 'bg-gray-100 text-gray-700',
  'Packing': 'bg-yellow-50 text-yellow-800',
  'Shipped': 'bg-blue-50 text-blue-700',
  'Out for delivery': 'bg-orange-50 text-orange-700',
  'Delivered': 'bg-green-50 text-green-700',
  'Cancelled': 'bg-red-50 text-red-700',
  'Return requested': 'bg-amber-50 text-amber-800',
  'Returned': 'bg-gray-100 text-gray-700',
}

// One sentence about the refund, if there is one
export const refundText = (refund, currency) => {
  if (!refund) return null
  const amount = `${currency}${Number(refund.amount).toLocaleString('en-IN')}`
  if (refund.status === 'processed') {
    return `${amount} refunded${refund.processedAt ? ` on ${formatDate(refund.processedAt)}` : ''}. Banks usually show it within 5–7 working days.`
  }
  if (refund.method === 'manual') return `We'll contact you to pay back ${amount}.`
  return `Refund of ${amount} to your original payment method is in progress.`
}
