// Facts about an order, shared by the orders page, the returns queue and the dashboard

export const METHODS = { COD: 'Cash on delivery', Stripe: 'Card (Stripe)', Razorpay: 'Razorpay' }

export const awaitingPayment = (order) => order.paymentMethod !== 'COD' && !order.payment

// Orders that need the admin to do something
export const needsAction = (order) =>
  order.status === 'Return requested' ||
  order.refund?.status === 'failed' ||
  (order.refund?.method === 'manual' && order.refund.status === 'pending')
