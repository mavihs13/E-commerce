import { currency } from '../App'

// Formatting shared by the admin pages

export const money = (amount) => `${currency}${Number(amount || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

// ₹1.2L, ₹45K: for chart axes, where space is short
export const compactMoney = (amount) => {
  if (amount >= 1e7) return `${currency}${+(amount / 1e7).toFixed(1)}Cr`
  if (amount >= 1e5) return `${currency}${+(amount / 1e5).toFixed(1)}L`
  if (amount >= 1e4) return `${currency}${+(amount / 1e3).toFixed(0)}K`
  return `${currency}${Math.round(amount).toLocaleString('en-IN')}`
}

export const when = (value) => new Date(value).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

export const day = (value) => new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

// "2026-12-04" (a store day from the API) as "4 Dec"
export const shortDay = (key) => new Date(`${key}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
export const longDay = (key) => new Date(`${key}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })

// The order number the admin and customers see: the end of its id
export const orderNumber = (order) => String(order._id).slice(-8).toUpperCase()

export const plural = (count, word, many = `${word}s`) => `${count.toLocaleString('en-IN')} ${count === 1 ? word : many}`

// Whole days since a moment, e.g. for how long a return has waited
export const daysSince = (value) => Math.floor((Date.now() - new Date(value).getTime()) / 86400000)
