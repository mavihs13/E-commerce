import crypto from 'crypto'
import orderModel from "../models/orderModel.js";
import userModel from "../models/userModel.js";
import { buildOrderItems, deliveryCharge } from "../utils/orderPricing.js";
import { reserveStock, releaseStock } from "../utils/stock.js";
import Stripe from 'stripe'
import Razorpay from 'razorpay'

//global variable
const currency = 'inr'


// Gatway initialize
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY)

// Razorpay is created on first use, so the server still starts when its keys aren't set
let razorpayInstance = null
const getRazorpay = () => {
    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
        throw new Error('Razorpay is not configured on the server')
    }
    if (!razorpayInstance) {
        razorpayInstance = new Razorpay({
            key_id: process.env.RAZORPAY_KEY_ID,
            key_secret: process.env.RAZORPAY_KEY_SECRET
        })
    }
    return razorpayInstance
}

// The Razorpay SDK rejects with plain objects rather than Error instances
const errorMessage = (error) => error?.message || error?.error?.description || 'Something went wrong'

const markPaid = async (order, userId) => {
    order.payment = true
    await order.save()
    await userModel.findByIdAndUpdate(userId, { cartData: {} })
}

// Prices the cart from the database, takes the items out of stock and saves the order.
// If saving fails, the stock is put back.
const createOrder = async ({ userId, items, address, paymentMethod }) => {
    const { items: orderItems, amount } = await buildOrderItems(items)
    await reserveStock(orderItems)
    try {
        return await orderModel.create({
            userId,
            items: orderItems,
            amount,
            address,
            paymentMethod,
            payment: false,
            date: Date.now()
        })
    } catch (error) {
        await releaseStock(orderItems)
        throw error
    }
}

// Removes an unpaid online order and puts its items back in stock.
// Only the call that actually deletes the order releases the stock, so two
// verify requests arriving together can't return it twice.
const cancelUnpaidOrder = async (orderId) => {
    const order = await orderModel.findOneAndDelete({ _id: orderId, payment: false })
    if (order) {
        await releaseStock(order.items)
    }
}


// Placing Order using COD method

const placeOrder = async(req,res)=>{

    try {
        const { items, address } = req.body;
        const userId = req.userId;
        await createOrder({ userId, items, address, paymentMethod: "COD" })

        await userModel.findByIdAndUpdate(userId,{cartData:{}})

        res.json({success:true,message:"order Placed"})



    } catch (error) {
        console.log(error)
        res.json({success:false,message:error.message})
    }
}

//placong Order using STRIP

const placeOrderStrip = async(req,res)=>{

    try {
        const { items, address } = req.body;
        const userId = req.userId;
        const { origin }= req.headers;
        const newOrder = await createOrder({ userId, items, address, paymentMethod: "Stripe" })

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
            const session = await stripe.checkout.sessions.create({
                success_url:`${origin}/verify?success=true&orderId=${newOrder._id}`, cancel_url:`${origin}/verify?success=false&orderId=${newOrder._id}`,
                line_items,
                mode:'payment',
                metadata:{ orderId: String(newOrder._id) }
            })

            newOrder.stripeSessionId = session.id
            await newOrder.save()

            res.json({success:true,session_url:session.url})
        } catch (error) {
            await cancelUnpaidOrder(newOrder._id)
            throw error
        }

    } catch (error) {
        console.log(error)
        res.json({success:false,message:error.message})
    }

}

// Verify stripe payment
// The success flag in the URL is ignored: Stripe is asked whether the session was actually paid.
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

        const session = await stripe.checkout.sessions.retrieve(order.stripeSessionId)

        if (session.payment_status === 'paid') {
            await markPaid(order, userId)
            return res.json({ success: true })
        }

        // Not paid: close the session so it can't be paid after its order is gone
        if (session.status === 'open') {
            await stripe.checkout.sessions.expire(session.id)
        }
        await cancelUnpaidOrder(order._id)
        res.json({ success: false, message: 'Payment was not completed' })
    } catch (error) {
        console.log(error)
        res.json({success:false,message:error.message})
    }
}

// placing order using razorpay

const placeOrderRazorpay = async(req,res)=>{
    try {
        const razorpay = getRazorpay()
        const { items, address } = req.body;
        const userId = req.userId;
        const newOrder = await createOrder({ userId, items, address, paymentMethod: "Razorpay" })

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
        console.log(error)
        res.json({ success: false, message: errorMessage(error) })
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
            const razorpayOrder = await getRazorpay().orders.fetch(order.razorpayOrderId)
            if (razorpayOrder.status === 'paid') {
                await markPaid(order, userId)
                return res.json({ success: true })
            }
            await cancelUnpaidOrder(order._id)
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

        await markPaid(order, userId)
        res.json({ success: true })
    } catch (error) {
        console.log(error)
        res.json({ success: false, message: errorMessage(error) })
    }
}

//All orders data for admin panel

const allOrders = async(req,res)=>{
    try{

        const orders = await orderModel.find({})
        res.json({success:true,orders})
    }catch(error){

        res.json({success:false,message:error.message})

    }

}

// user order data for frontend

const userOrders = async(req,res)=>{

    try {
        const userId = req.userId;
        const orders = await orderModel.find({userId}).sort({date:-1})
        res.json({success:true,orders})
    } catch (error) {
        res.json({success:false,message:error.message})
    }
}

// update order status from admin panel

const updateStatus = async(req,res)=>{
    try {

        const{orderId, status} = req.body

        await orderModel.findByIdAndUpdate(orderId,{status})

        res.json({success:true,message:'status updated'})


    } catch (error) {
        console.log(error)
        res.json({success:false,message:error.message})
    }
}

export {placeOrder , placeOrderStrip , placeOrderRazorpay , allOrders , userOrders , updateStatus, verifyStripe, verifyRazorpay}
