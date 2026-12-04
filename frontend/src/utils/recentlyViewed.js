// Products the shopper opened lately, newest first, kept in this browser
const KEY = 'recentlyViewed'
const MAX = 12

export const readRecentlyViewed = () => {
  try {
    const ids = JSON.parse(localStorage.getItem(KEY))
    return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : []
  } catch {
    return []
  }
}

export const rememberViewed = (productId) => {
  const ids = [productId, ...readRecentlyViewed().filter((id) => id !== productId)].slice(0, MAX)
  localStorage.setItem(KEY, JSON.stringify(ids))
}

export const clearRecentlyViewed = () => localStorage.removeItem(KEY)
