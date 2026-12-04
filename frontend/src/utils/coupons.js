// The discount a code gives on a subtotal, to show in the cart. The server works it out
// again when the order is placed, and its figure is the one charged.
export const couponDiscount = (coupon, subtotal) => {
  if (!coupon || subtotal < (coupon.minOrder || 0)) return 0
  let discount = coupon.type === 'percent' ? (subtotal * coupon.value) / 100 : coupon.value
  if (coupon.type === 'percent' && coupon.maxDiscount) discount = Math.min(discount, coupon.maxDiscount)
  return Math.round(Math.min(discount, subtotal) * 100) / 100
}

// "10% off (up to ₹200)" or "₹150 off", for codes without a description
export const couponSummary = (coupon, currency) => {
  const amount = coupon.type === 'percent'
    ? `${coupon.value}% off${coupon.maxDiscount ? ` (up to ${currency}${coupon.maxDiscount})` : ''}`
    : `${currency}${coupon.value} off`
  return coupon.minOrder ? `${amount} on orders of ${currency}${coupon.minOrder} or more` : amount
}
