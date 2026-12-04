import mongoose from 'mongoose'

// One message in a customer's or the admin's inbox. Rows are created by the
// notification service whenever the shop changes something that person cares about.
//
// audience separates the two inboxes: 'user' rows belong to userId, while 'admin'
// rows are shared by the store's single admin account.
const notificationSchema = new mongoose.Schema({
    audience: { type: String, enum: ['user', 'admin'], required: true, default: 'user' },
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'user',
        required() { return this.audience === 'user' },
    },

    // A broad category ("product", "order") and the exact thing that happened
    type: { type: String, required: true },
    event: { type: String, required: true },

    title: { type: String, required: true },
    message: { type: String, required: true },
    // A storefront path the message opens when clicked, e.g. /product/:id or /orders
    link: { type: String },
    // Product thumbnail, where one makes the message easier to scan
    image: { type: String },

    read: { type: Boolean, default: false },
    readAt: { type: Date },
    createdAt: { type: Date, default: Date.now },
})

notificationSchema.index({ userId: 1, createdAt: -1 })
notificationSchema.index({ userId: 1, read: 1 })
notificationSchema.index({ audience: 1, createdAt: -1 })
// Old messages are tidied up after 90 days; the inbox is a short-lived feed, not an archive
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 })

const notificationModel = mongoose.models.notification || mongoose.model('notification', notificationSchema)

export default notificationModel
