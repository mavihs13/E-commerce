import { notifyAllUsers, notifyProductWatchers } from '../services/notificationService.js'

// Messages customers get when the admin changes the catalogue.
// New products go to everyone; edits and removals go only to people who saved the
// product to their wishlist or left it in their cart.

const money = (amount) => `₹${Number(amount).toLocaleString('en-IN')}`

const productLink = (product) => `/product/${product._id}`

const stockBySize = (product) => new Map((product.sizes || []).map((entry) => [String(entry.size), entry.stock]))

const TEXT_FIELDS = ['name', 'description', 'category', 'subCategory', 'material', 'color', 'fit', 'occasion', 'care']

const sameImages = (before, after) => JSON.stringify(before.image || []) === JSON.stringify(after.image || [])

// What changed between the product before and after an edit, as one message.
// Returns no changes when nothing a customer would notice changed.
export const productChangeSummary = (before, after) => {
    const changes = []
    let event = 'product_updated'

    if (before.price !== after.price) {
        if (after.price < before.price) {
            event = 'price_drop'
            changes.push(`Now ${money(after.price)}, down from ${money(before.price)}.`)
        } else {
            changes.push(`The price is now ${money(after.price)}.`)
        }
    }

    const oldStock = stockBySize(before)
    const restocked = (after.sizes || [])
        .filter((entry) => (oldStock.get(String(entry.size)) ?? 0) === 0 && entry.stock > 0)
        .map((entry) => String(entry.size))
    if (restocked.length > 0) {
        if (event === 'product_updated') event = 'back_in_stock'
        changes.push(`Back in stock in size ${restocked.join(', ')}.`)
    }

    const detailsChanged =
        TEXT_FIELDS.some((field) => String(before[field] ?? '') !== String(after[field] ?? '')) ||
        !sameImages(before, after) ||
        Boolean(before.bestSeller) !== Boolean(after.bestSeller)
    if (detailsChanged) changes.push('The product details have been updated.')

    return { event, changes }
}

export const notifyNewProduct = (product) =>
    notifyAllUsers({
        type: 'product',
        event: 'product_added',
        title: `New arrival: ${product.name}`,
        message: `${product.name} is now available in the store.`,
        link: productLink(product),
        image: product.image?.[0],
    })

export const notifyProductChanges = (before, after) => {
    const { event, changes } = productChangeSummary(before, after)
    if (changes.length === 0) return Promise.resolve([])
    return notifyProductWatchers(after._id, {
        type: 'product',
        event,
        title: after.name,
        message: changes.join(' '),
        link: productLink(after),
        image: after.image?.[0],
    })
}

export const notifyProductRemoved = (product) =>
    notifyProductWatchers(product._id, {
        type: 'product',
        event: 'product_removed',
        title: `${product.name} is no longer available`,
        message: 'A product you saved or had in your cart has been removed from the store.',
        link: '/collection',
        image: product.image?.[0],
    })
