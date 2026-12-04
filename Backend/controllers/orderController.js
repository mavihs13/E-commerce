import crypto from 'crypto'
import orderModel from "../models/orderModel.js";
import { listOrders } from "../services/orderQueries.js";
import userModel from "../models/userModel.js";
import { deliveryCharge } from "../utils/orderPricing.js";
import { releaseStock } from "../utils/stock.js";
import { releaseCoupon } from "../utils/coupons.js";
import { getStripe, getRazorpay, errorMessage } from "../utils/payments.js";
import { notifyCustomer } from "../utils/orderEmails.js";
import { notifyAdmin } from "../services/notificationService.js";
import {
    FULFILMENT_STATUSES, CANCELLABLE_STATUSES, CANCELLED, RETURN_REQUESTED, RETURNED,
    UNPAID_ORDER_LIFETIME, awaitingPayment, canCancel, canRequestReturn, returnDeadline, historyEntry,
} from "../utils/orderStatus.js";
import {
    createOrder, markPaid, cancelUnpaidOrder, settleUnpaidOrder, refundOrder, retryRefund, markRefundProcessed,
} from "../services/orderService.js";

//global variable
const currency = 'inr'

const fail = (res, error) => {
    console.log(error)
    res.json({ success: false, message: errorMessage(error) })
}

// What customers see of an order: no payment service references, plus what they can do with it
const forCustomer = (order) => {
    // eslint-disable-next-line no-unused-vars
    const { stripeSessionId, stripePaymentIntentId, razorpayOrderId, razorpayPaymentId, ...rest } = order.toObject()
    if (rest.refund) {
        // eslint-disable-next-line no-unused-vars
        const { gatewayRefundId, error, ...refund } = rest.refund
        rest.refund = refund
    }
    return {
        ...rest,
        canCancel: canCancel(order),
        canReturn: canRequestReturn(order),
        returnBy: returnDeadline(order),
    }
}


// Placing Order using COD method

const placeOrder = async(req,res)=>{

    try {
        const { items, address, couponCode } = req.body;
        const userId = req.userId;
        const order = await createOrder({ userId, items, address, couponCode, paymentMethod: "COD" })

        await userModel.findByIdAndUpdate(userId,{cartData:{}})
        await notifyCustomer(order, 'placed')
        await notifyAdmin({
            type: "order",
            event: "new_order",
            title: `New order ${String(order._id).slice(-8).toUpperCase()}`,
            message: "A cash on delivery order needs processing.",
            link: "/orders",
        })

        res.json({success:true,message:"order Placed"})

    } catch (error) {
        fail(res, error)
    }
}

//placong Order using STRIP

const placeOrderStrip = async(req,res)=>{

    try {
        const stripe = getStripe()
        const { items, address, couponCode } = req.body;
        const userId = req.userId;
        const { origin }= req.headers;
        const newOrder = await createOrder({ userId, items, address, couponCode, paymentMethod: "Stripe" })

        const line_items = newOrder.items.map((item)=>({
            price_data:{
                currency:currency,
                product_data:{
                    name:item.name
                },
                unit_amount: Math.round(item.price * 100)
            },
            quantity:item.quantity
        }))
        line_items.push({
            price_data:{
                currency:currency,
                product_data:{
                    name:'Delivery Charges'
                },
                unit_amount:Math.round(deliveryCharge*100)
            },
            quantity:1
        })

        try {
            // Stripe takes a coupon's discount as a one-off Stripe coupon for this checkout
            const discounts = []
            if (newOrder.discount > 0) {
                const stripeCoupon = await stripe.coupons.create({
                    amount_off: Math.round(newOrder.discount * 100),
                    currency,
                    duration: 'once',
                    max_redemptions: 1,
                    name: `Code ${newOrder.couponCode}`,
                })
                discounts.push({ coupon: stripeCoupon.id })
            }

            const session = await stripe.checkout.sessions.create({
                success_url:`${origin}/verify?success=true&orderId=${newOrder._id}`, cancel_url:`${origin}/verify?success=false&orderId=${newOrder._id}`,
                line_items,
                ...(discounts.length > 0 ? { discounts } : {}),
                mode:'payment',
                metadata:{ orderId: String(newOrder._id) },
                // The checkout closes when the unpaid order would be removed (Stripe's minimum is 30 minutes)
                expires_at: Math.floor((Date.now() + UNPAID_ORDER_LIFETIME) / 1000) + 60,
            })

            newOrder.stripeSessionId = session.id
            await newOrder.save()

            res.json({success:true,session_url:session.url})
        } catch (error) {
            await cancelUnpaidOrder(newOrder._id)
            throw error
        }

    } catch (error) {
        fail(res, error)
    }

}

// Verify stripe payment, when the customer comes back from Stripe.
// The success flag in the URL is ignored: Stripe is asked whether the session was actually paid.
// The webhook (controllers/webhookController.js) does the same if the customer never comes back.
const verifyStripe = async(req,res)=>{
    const { orderId } = req.body;
    const userId = req.userId;

    try {
        const order = await orderModel.findOne({ _id: orderId, userId })
        if (!order) {
            return res.json({ success: false, message: 'Order not found' })
        }
        if (order.payment) {
            return res.json({ success: true })
        }
        if (!order.stripeSessionId) {
            return res.json({ success: false, message: 'No Stripe payment found for this order' })
        }

        if (await settleUnpaidOrder(order) === 'paid') {
            return res.json({ success: true })
        }
        res.json({ success: false, message: 'Payment was not completed' })
    } catch (error) {
        fail(res, error)
    }
}

// placing order using razorpay

const placeOrderRazorpay = async(req,res)=>{
    try {
        const razorpay = getRazorpay()
        const { items, address, couponCode } = req.body;
        const userId = req.userId;
        const newOrder = await createOrder({ userId, items, address, couponCode, paymentMethod: "Razorpay" })

        try {
            const razorpayOrder = await razorpay.orders.create({
                amount: Math.round(newOrder.amount * 100),
                currency: currency.toUpperCase(),
                receipt: String(newOrder._id)
            })

            newOrder.razorpayOrderId = razorpayOrder.id
            await newOrder.save()

            res.json({
                success: true,
                orderId: newOrder._id,
                order: razorpayOrder,
                keyId: process.env.RAZORPAY_KEY_ID
            })
        } catch (error) {
            await cancelUnpaidOrder(newOrder._id)
            throw error
        }
    } catch (error) {
        fail(res, error)
    }
}

// Verify razorpay payment
// With a payment id and signature, the signature is checked against our key secret.
// Without them the customer closed the payment window: Razorpay is asked whether the
// order got paid anyway, and if not, the unpaid order is removed.
const verifyRazorpay = async(req,res)=>{
    try {
        const { orderId, razorpay_payment_id, razorpay_signature } = req.body;
        const userId = req.userId;

        const order = await orderModel.findOne({ _id: orderId, userId })
        if (!order || !order.razorpayOrderId) {
            return res.json({ success: false, message: 'Order not found' })
        }
        if (order.payment) {
            return res.json({ success: true })
        }

        if (!razorpay_payment_id || !razorpay_signature) {
            if (await settleUnpaidOrder(order) === 'paid') {
                return res.json({ success: true })
            }
            return res.json({ success: false, message: 'Payment cancelled' })
        }

        getRazorpay() // throws if the key secret isn't configured
        const expected = crypto
            .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
            .update(`${order.razorpayOrderId}|${razorpay_payment_id}`)
            .digest('hex')
        const expectedBuffer = Buffer.from(expected)
        const receivedBuffer = Buffer.from(String(razorpay_signature))
        const valid = expectedBuffer.length === receivedBuffer.length && crypto.timingSafeEqual(expectedBuffer, receivedBuffer)

        if (!valid) {
            return res.json({ success: false, message: 'Payment verification failed' })
        }

        await markPaid(order._id, { razorpayPaymentId: razorpay_payment_id })
        res.json({ success: true })
    } catch (error) {
        fail(res, error)
    }
}

// ---------- customers ----------

// user order data for frontend

const userOrders = async(req,res)=>{

    try {
        const userId = req.userId;
        const orders = await orderModel.find({userId}).sort({date:-1})
        res.json({success:true,orders:orders.map(forCustomer)})
    } catch (error) {
        fail(res, error)
    }
}

// Puts a cancelled order's items back in stock, gives back its coupon use, refunds it
// if it was paid and tells the customer
const finishCancellation = async (order) => {
    await releaseStock(order.items)
    await releaseCoupon(order)
    const updated = order.payment ? await refundOrder(order) : order
    await notifyCustomer(updated, 'cancelled')
    return updated
}

// Why an order can't be cancelled, for the message
const cancelRefusal = (order) => {
    if (order.status === CANCELLED) return 'This order is already cancelled'
    if (awaitingPayment(order)) return "This order is still waiting for payment. If it isn't paid, it is removed automatically."
    if (order.status === 'Delivered' || order.status === RETURN_REQUESTED || order.status === RETURNED) {
        return 'This order was delivered. You can ask to return it instead.'
    }
    return "This order has already shipped, so it can't be cancelled. You can return it after it arrives."
}

const cancelOrder = async(req,res)=>{
    try {
        const { orderId, reason } = req.body
        const order = await orderModel.findOneAndUpdate(
            {
                _id: orderId,
                userId: req.userId,
                status: { $in: CANCELLABLE_STATUSES },
                $or: [{ paymentMethod: 'COD' }, { payment: true }],
            },
            {
                $set: { status: CANCELLED, cancelledBy: 'customer', cancelReason: reason || 'Cancelled by the customer' },
                $push: { statusHistory: historyEntry(CANCELLED, reason) },
            },
            { returnDocument: 'after' },
        )
        if (!order) {
            const existing = await orderModel.findOne({ _id: orderId, userId: req.userId })
            return res.json({ success: false, message: existing ? cancelRefusal(existing) : 'Order not found' })
        }

        const updated = await finishCancellation(order)
        await notifyAdmin({
            type: "order",
            event: "order_cancelled",
            title: `Order ${String(order._id).slice(-8).toUpperCase()} cancelled`,
            message: "A customer cancelled their order.",
            link: "/orders",
        })
        res.json({
            success: true,
            message: updated.refund ? 'Order cancelled. Your refund has been started.' : 'Order cancelled',
            order: forCustomer(updated),
        })
    } catch (error) {
        fail(res, error)
    }
}

const requestReturn = async(req,res)=>{
    try {
        const { orderId, reason } = req.body
        const existing = await orderModel.findOne({ _id: orderId, userId: req.userId })
        if (!existing) {
            return res.json({ success: false, message: 'Order not found' })
        }
        if (!canRequestReturn(existing)) {
            let message = 'Only delivered orders can be returned'
            if (existing.returnRequest?.status) message = 'A return was already requested for this order'
            else if (existing.status === 'Delivered') message = `The return window for this order closed on ${returnDeadline(existing).toDateString()}`
            return res.json({ success: false, message })
        }

        const order = await orderModel.findOneAndUpdate(
            { _id: orderId, userId: req.userId, status: 'Delivered', 'returnRequest.status': { $exists: false } },
            {
                $set: { status: RETURN_REQUESTED, returnRequest: { status: 'requested', reason, requestedAt: new Date() } },
                $push: { statusHistory: historyEntry(RETURN_REQUESTED, reason) },
            },
            { returnDocument: 'after' },
        )
        if (!order) {
            return res.json({ success: false, message: 'A return was already requested for this order' })
        }

        await notifyCustomer(order, 'return_requested')
        await notifyAdmin({
            type: "order",
            event: "return_requested",
            title: `Return requested for order ${String(order._id).slice(-8).toUpperCase()}`,
            message: reason,
            link: "/returns",
        })
        res.json({ success: true, message: "Return requested. We'll email you when it's reviewed.", order: forCustomer(order) })
    } catch (error) {
        fail(res, error)
    }
}

// ---------- admin ----------

// One page of orders for the admin panel: a view (such as "to ship"), searched and
// filtered, with how many orders each view has

const allOrders = async(req,res)=>{
    try{
        res.json({ success: true, ...(await listOrders(req.body)) })
    }catch(error){
        fail(res, error)
    }
}

// Emails customers get when their order moves along
const STATUS_EMAILS = ['Shipped', 'Out for delivery', 'Delivered']

// update order status from admin panel: only the delivery steps, and only for orders
// that are paid (or cash on delivery) and not cancelled or returned
const updateStatus = async(req,res)=>{
    try {
        const { orderId, status } = req.body

        const order = await orderModel.findById(orderId)
        if (!order) {
            return res.json({ success: false, message: 'Order not found' })
        }
        if (order.status === status) {
            return res.json({ success: true, message: 'status updated' })
        }
        if (!FULFILMENT_STATUSES.includes(order.status)) {
            return res.json({ success: false, message: `This order is ${order.status.toLowerCase()}, so its status can't be changed` })
        }
        if (awaitingPayment(order)) {
            return res.json({ success: false, message: "This order hasn't been paid yet" })
        }

        const set = { status }
        // Cash on delivery is paid when it's delivered
        if (status === 'Delivered' && !order.payment) {
            set.payment = true
            set.paidAt = new Date()
        }
        // Only if nothing changed it meanwhile (such as the customer cancelling)
        const updated = await orderModel.findOneAndUpdate(
            { _id: orderId, status: order.status },
            { $set: set, $push: { statusHistory: historyEntry(status) } },
            { returnDocument: 'after' },
        )
        if (!updated) {
            return res.json({ success: false, message: 'The order changed meanwhile. Reload and try again.' })
        }

        if (STATUS_EMAILS.includes(status)) await notifyCustomer(updated, status)
        res.json({success:true,message:'status updated'})

    } catch (error) {
        fail(res, error)
    }
}

// The shop cancels an order (e.g. it can't be fulfilled). Allowed until it's delivered.
const adminCancelOrder = async(req,res)=>{
    try {
        const { orderId, reason } = req.body
        const cancellable = FULFILMENT_STATUSES.filter((status) => status !== 'Delivered')
        const order = await orderModel.findOneAndUpdate(
            { _id: orderId, status: { $in: cancellable }, $or: [{ paymentMethod: 'COD' }, { payment: true }] },
            {
                $set: { status: CANCELLED, cancelledBy: 'store', cancelReason: reason },
                $push: { statusHistory: historyEntry(CANCELLED, reason) },
            },
            { returnDocument: 'after' },
        )
        if (!order) {
            const existing = await orderModel.findById(orderId)
            let message = 'Order not found'
            if (existing && awaitingPayment(existing)) message = "This order hasn't been paid yet; it is removed automatically if it isn't paid"
            else if (existing) message = `This order is ${existing.status.toLowerCase()}, so it can't be cancelled`
            return res.json({ success: false, message })
        }

        const updated = await finishCancellation(order)
        res.json({ success: true, message: updated.refund ? 'Order cancelled and refund started' : 'Order cancelled', order: updated })
    } catch (error) {
        fail(res, error)
    }
}

// Approves or rejects a customer's return request. Approving puts the items back in
// stock and refunds the order.
const decideReturn = async(req,res)=>{
    try {
        const { orderId, approve, note } = req.body
        const decided = { 'returnRequest.decidedAt': new Date(), ...(note ? { 'returnRequest.note': note } : {}) }
        const order = await orderModel.findOneAndUpdate(
            { _id: orderId, status: RETURN_REQUESTED, 'returnRequest.status': 'requested' },
            approve
                ? { $set: { status: RETURNED, 'returnRequest.status': 'approved', ...decided }, $push: { statusHistory: historyEntry(RETURNED, note) } }
                // Back to delivered; "Return rejected" isn't a status, so the return window doesn't restart
                : { $set: { status: 'Delivered', 'returnRequest.status': 'rejected', ...decided }, $push: { statusHistory: historyEntry('Return rejected', note) } },
            { returnDocument: 'after' },
        )
        if (!order) {
            return res.json({ success: false, message: 'There is no return request waiting on this order' })
        }

        let updated = order
        if (approve) {
            await releaseStock(order.items)
            if (order.payment) updated = await refundOrder(order)
        }
        await notifyCustomer(updated, approve ? 'return_approved' : 'return_rejected')
        res.json({ success: true, message: approve ? 'Return approved' : 'Return rejected', order: updated })
    } catch (error) {
        fail(res, error)
    }
}

// Retries a refund the payment service refused, or records that a cash on delivery
// refund was paid back by hand
const refundAction = async(req,res)=>{
    try {
        const { orderId } = req.body
        const order = await orderModel.findById(orderId)
        if (!order?.refund) {
            return res.json({ success: false, message: 'This order has no refund' })
        }
        const { method, status } = order.refund
        if (status === 'processed') {
            return res.json({ success: false, message: 'This order is already refunded' })
        }

        if (method === 'manual') {
            const updated = await markRefundProcessed({ _id: orderId })
            return updated
                ? res.json({ success: true, message: 'Refund marked as paid', order: updated })
                : res.json({ success: false, message: 'This order is already refunded' })
        }

        if (status === 'pending') {
            return res.json({ success: false, message: `The refund is in progress at ${order.paymentMethod}` })
        }
        const updated = await retryRefund(orderId)
        if (!updated) {
            return res.json({ success: false, message: 'The refund is already being retried' })
        }
        if (updated.refund.status === 'failed') {
            return res.json({ success: false, message: `Refund failed again: ${updated.refund.error}`, order: updated })
        }
        res.json({ success: true, message: updated.refund.status === 'processed' ? 'Refund sent' : 'Refund started', order: updated })
    } catch (error) {
        fail(res, error)
    }
}

export {
    placeOrder, placeOrderStrip, placeOrderRazorpay, verifyStripe, verifyRazorpay,
    userOrders, cancelOrder, requestReturn,
    allOrders, updateStatus, adminCancelOrder, decideReturn, refundAction,
}
