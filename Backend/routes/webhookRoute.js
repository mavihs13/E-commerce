import express from "express";
import { stripeWebhook, razorpayWebhook } from "../controllers/webhookController.js";

// Payment services post events here. The body is kept as raw bytes, because the
// signatures are computed over exactly what was sent.
const webhookRouter = express.Router();

webhookRouter.use(express.raw({ type: "*/*", limit: "1mb" }));

webhookRouter.post("/stripe", stripeWebhook);
webhookRouter.post("/razorpay", razorpayWebhook);

export default webhookRouter;
