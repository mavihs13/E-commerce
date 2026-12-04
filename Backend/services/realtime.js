import { Server } from 'socket.io'
import { checkUserToken } from '../middleware/auth.js'
import { checkAdminToken } from '../middleware/adminAuth.js'
import { corsOrigin } from '../config/cors.js'

// Live updates over Socket.io. Each customer listens in their own room and the admin panel
// in a shared one; the server pushes small "something changed" events and the apps refetch.
//
// Everything here is optional: until attachRealtime() runs (in tests, or on hosts like Vercel
// that can't keep a socket open) the emit helpers do nothing, and the apps fall back to
// checking every minute.

const ADMIN_ROOM = 'admin'
const userRoom = (userId) => `user:${userId}`
// setTimeout can't wait longer than this (about 24.8 days)
const MAX_TIMER = 2 ** 31 - 1

let io = null

// Works out who a connection belongs to from the login token it sends
const identify = async (token) => {
    const admin = checkAdminToken(token)
    if (admin.admin) return { room: ADMIN_ROOM, exp: admin.exp }
    const user = await checkUserToken(token)
    if (user.userId) return { room: userRoom(user.userId), exp: user.exp }
    return { message: user.message }
}

export const attachRealtime = (httpServer) => {
    io = new Server(httpServer, {
        // The same sites as the API (CORS_ORIGINS)
        cors: { origin: corsOrigin },
        serveClient: false,
        // The apps only listen; nothing they send needs more than this
        maxHttpBufferSize: 10 * 1024,
    })

    io.use(async (socket, next) => {
        try {
            const who = await identify(socket.handshake.auth?.token)
            if (!who.room) return next(new Error(who.message))
            socket.data.room = who.room
            socket.data.exp = who.exp
            next()
        } catch (error) {
            console.log('Live updates sign-in failed:', error)
            next(new Error('Could not connect'))
        }
    })

    io.on('connection', (socket) => {
        socket.join(socket.data.room)
        // A login only lasts so long; end the connection when it runs out
        if (socket.data.exp) {
            const timer = setTimeout(() => socket.disconnect(true), Math.min(socket.data.exp * 1000 - Date.now(), MAX_TIMER))
            socket.on('disconnect', () => clearTimeout(timer))
        }
    })

    return io
}

// Stops the socket server (tests)
export const closeRealtime = async () => {
    if (!io) return
    const closing = io
    io = null
    await closing.close()
}

// Never lets a failed push break the change that triggered it
const emit = (rooms, event, data) => {
    if (!io) return
    try {
        io.to(rooms).emit(event, data)
    } catch (error) {
        console.log('Live update failed:', error)
    }
}

export const toUsers = (userIds, event, data) => {
    const rooms = [...new Set((userIds || []).filter(Boolean).map((id) => userRoom(String(id))))]
    if (rooms.length) emit(rooms, event, data)
}

export const toUser = (userId, event, data) => toUsers([userId], event, data)

export const toAdmin = (event, data) => emit(ADMIN_ROOM, event, data)

// An order was placed, paid, moved on, cancelled, returned or refunded (or an unpaid one
// was removed). The customer and the admin panel both refetch what they show; the event
// carries no status because some updates hand back the order as it was before the change.
export const orderChanged = (order, { removed = false } = {}) => {
    if (!order) return
    const update = { orderId: String(order._id), removed }
    toUser(order.userId, 'order', update)
    toAdmin('order', update)
}
