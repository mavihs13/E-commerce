// True when every size of the product has run out
export const isSoldOut = (product) => product.sizes.every((entry) => entry.stock === 0)

// Prices to two decimal places, e.g. 199.5 -> "199.50"
export const formatMoney = (amount) => Number(amount).toFixed(2)
