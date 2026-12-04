import express from "express";

import {
    placeOrder, placeOrderStrip, placeOrderRazorpay, verifyStripe, verifyRazorpay,
    userOrders, cancelOrder, requestReturn,
    allOrders, updateStatus, adminCancelOrder, decideReturn, refundAction,
} from "../controllers/orderController.js";
import adminAuth from "../middleware/adminAuth.js"
import authUser, { requireVerifiedEmail } from "../middleware/auth.js";
import validate from "../middleware/validate.js";
import { orderLimiter } from "../middleware/rateLimits.js";
import {
    placeOrderSchema, updateStatusSchema, verifyStripeSchema, verifyRazorpaySchema,
    cancelOrderSchema, adminCancelOrderSchema, returnRequestSchema, decideReturnSchema, orderIdSchema, listOrdersSchema,
} from "../validation/schemas.js";

const orderRouter = express.Router();

//ADMIN FEATURES
orderRouter.post('/list',adminAuth,validate(listOrdersSchema),allOrders)
orderRouter.post('/status',adminAuth,validate(updateStatusSchema),updateStatus)
orderRouter.post('/admin-cancel',adminAuth,validate(adminCancelOrderSchema),adminCancelOrder)
orderRouter.post('/return/decide',adminAuth,validate(decideReturnSchema),decideReturn)
orderRouter.post('/refund',adminAuth,validate(orderIdSchema),refundAction)

//PAYMENT FEATURES (a confirmed email is needed to order)
orderRouter.post('/place',authUser,orderLimiter,requireVerifiedEmail,validate(placeOrderSchema),placeOrder)
orderRouter.post('/stripe',authUser,orderLimiter,requireVerifiedEmail,validate(placeOrderSchema),placeOrderStrip)
orderRouter.post('/razorpay',authUser,orderLimiter,requireVerifiedEmail,validate(placeOrderSchema),placeOrderRazorpay)

//USER FEATURE
orderRouter.post('/userorders',authUser,userOrders)
orderRouter.post('/cancel',authUser,validate(cancelOrderSchema),cancelOrder)
orderRouter.post('/return',authUser,validate(returnRequestSchema),requestReturn)

// verify payment
orderRouter.post('/verifyStripe',authUser,validate(verifyStripeSchema),verifyStripe)
orderRouter.post('/verifyRazorpay',authUser,validate(verifyRazorpaySchema),verifyRazorpay)

export default orderRouter
