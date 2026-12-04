import express from "express";

import {placeOrder , placeOrderStrip , placeOrderRazorpay , allOrders , userOrders , updateStatus,verifyStripe,verifyRazorpay} from "../controllers/orderController.js";
import adminAuth from "../middleware/adminAuth.js"
import authUser, { requireVerifiedEmail } from "../middleware/auth.js";
import validate from "../middleware/validate.js";
import { placeOrderSchema, updateStatusSchema, verifyStripeSchema, verifyRazorpaySchema } from "../validation/schemas.js";

const orderRouter = express.Router();

//ADMIN FEATURES
orderRouter.post('/list',adminAuth,allOrders)
orderRouter.post('/status',adminAuth,validate(updateStatusSchema),updateStatus)

//PAYMENT FEATURES (a confirmed email is needed to order)
orderRouter.post('/place',authUser,requireVerifiedEmail,validate(placeOrderSchema),placeOrder)
orderRouter.post('/stripe',authUser,requireVerifiedEmail,validate(placeOrderSchema),placeOrderStrip)
orderRouter.post('/razorpay',authUser,requireVerifiedEmail,validate(placeOrderSchema),placeOrderRazorpay)

//USER FEATURE
orderRouter.post('/userorders',authUser,userOrders)

// verify payment
orderRouter.post('/verifyStripe',authUser,validate(verifyStripeSchema),verifyStripe)
orderRouter.post('/verifyRazorpay',authUser,validate(verifyRazorpaySchema),verifyRazorpay)

export default orderRouter
