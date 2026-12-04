import mongoose from 'mongoose'
import { orderChanged } from '../services/realtime.js'

// One entry each time the order's status changes, shown to the customer as a timeline
const historySchema = new mongoose.Schema({
    status:{type:String, required:true},
    at:{type:Date, required:true},
    note:{type:String},
}, { _id:false })

// Money sent back to the customer after a cancellation or return.
// method is the payment service ("stripe", "razorpay") or "manual" for cash on delivery,
// where the shop pays the customer back itself.
const refundSchema = new mongoose.Schema({
    method:{type:String, required:true},
    status:{type:String, enum:['pending','processed','failed'], required:true},
    amount:{type:Number, required:true},
    gatewayRefundId:{type:String},
    error:{type:String},
    requestedAt:{type:Date},
    processedAt:{type:Date},
}, { _id:false })

const returnRequestSchema = new mongoose.Schema({
    status:{type:String, enum:['requested','approved','rejected'], required:true},
    reason:{type:String, required:true},
    requestedAt:{type:Date, required:true},
    decidedAt:{type:Date},
    note:{type:String},
}, { _id:false })

const orderSchema =  new mongoose.Schema({
    userId:{type:String, required:true},
    items:{type:Array , required:true},
    // What the customer pays: items, less any coupon discount, plus delivery
    amount:{type:Number , required:true},
    // Items before the discount; orders from before coupons don't have it
    subtotal:{type:Number},
    couponCode:{type:String},
    discount:{type:Number},
    address:{type:Object , required:true},
    status:{type:String , required:true , default:'Order Placed'},
    statusHistory:{type:[historySchema], default:undefined},
    paymentMethod:{type:String , required:true},
    payment:{type:Boolean , required:true , default:false},
    paidAt:{type:Date},
    date:{type:Number , required:true},
    // Payment service references, used to check payments and send refunds
    stripeSessionId:{type:String},
    stripePaymentIntentId:{type:String},
    razorpayOrderId:{type:String},
    razorpayPaymentId:{type:String},
    cancelReason:{type:String},
    cancelledBy:{type:String, enum:['customer','store']},
    returnRequest:{type:returnRequestSchema},
    refund:{type:refundSchema},
})

orderSchema.index({ userId: 1, date: -1 })
orderSchema.index({ stripeSessionId: 1 }, { sparse: true })
orderSchema.index({ razorpayOrderId: 1 }, { sparse: true })
orderSchema.index({ 'refund.gatewayRefundId': 1 }, { sparse: true })
// Coupon uses per customer, and "frequently bought together"
orderSchema.index({ userId: 1, couponCode: 1 }, { sparse: true })
orderSchema.index({ 'items._id': 1 })
// For the job that removes online orders left unpaid
orderSchema.index({ payment: 1, paymentMethod: 1, date: 1 })

// Every change to an order is pushed to its customer and the admin panel as it happens.
// Placing (create/save), status changes, cancellations, returns and refunds all go through these.
orderSchema.post('save', (order) => orderChanged(order))
orderSchema.post('findOneAndUpdate', (order) => orderChanged(order))
orderSchema.post('findOneAndDelete', (order) => orderChanged(order, { removed: true }))

const orderModel = mongoose.models.order || mongoose.model('order',orderSchema)
export default orderModel;
