import userModel from '../models/userModel.js'
import notificationModel from '../models/notificationModel.js'
import { toAdmin, toUser } from './realtime.js'

// Creates inbox messages. Everything here is best-effort: a notification must never
// fail the product save, order change or checkout that triggered it, so failures are
// logged and swallowed.

const logFailure = (error) => console.log('Could not create notification:', error)

const asIds = (userIds) => [...new Set((userIds || []).map((id) => String(id)))]

// Pushes a new message to whoever it is for, if they have the store or admin panel open
const announce = (notification) => {
    if (!notification) return notification
    const live = notification.toJSON ? notification.toJSON() : notification
    if (live.audience === 'admin') toAdmin('notification', live)
    else toUser(live.userId, 'notification', live)
    return notification
}

// Saves many rows for many customers in one round trip
const persist = async (docs) => {
    if (docs.length === 0) return []
    try {
        const saved = await notificationModel.insertMany(docs, { ordered: false })
        saved.forEach(announce)
        return saved
    } catch (error) {
        logFailure(error)
        return []
    }
}

// A message for one customer
export const notifyUser = async (userId, payload) => {
    if (!userId) return null
    try {
        return announce(await notificationModel.create({ ...payload, audience: 'user', userId }))
    } catch (error) {
        logFailure(error)
        return null
    }
}

// The same message for a list of customers
export const notifyUsers = (userIds, payload) =>
    persist(asIds(userIds).map((userId) => ({ ...payload, audience: 'user', userId })))

// A message for every customer, used when a product goes on sale
export const notifyAllUsers = async (payload) => {
    try {
        const users = await userModel.find({}, { _id: 1 }).lean()
        return await notifyUsers(users.map((user) => user._id), payload)
    } catch (error) {
        logFailure(error)
        return []
    }
}

// Customers who saved this product to their wishlist or left it in their cart
export const notifyProductWatchers = async (productId, payload) => {
    try {
        const id = String(productId)
        const users = await userModel
            .find({ $or: [{ wishlist: id }, { [`cartData.${id}`]: { $exists: true } }] }, { _id: 1 })
            .lean()
        return await notifyUsers(users.map((user) => user._id), payload)
    } catch (error) {
        logFailure(error)
        return []
    }
}

// A message for the admin panel. The shop has one admin login, so the inbox is shared.
export const notifyAdmin = async (payload) => {
    try {
        return announce(await notificationModel.create({ ...payload, audience: 'admin', userId: undefined }))
    } catch (error) {
        logFailure(error)
        return null
    }
}
