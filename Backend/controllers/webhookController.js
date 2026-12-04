import crypto from "crypto";
import mongoose from "mongoose";
import orderModel from "../models/orderModel.js";
import { getStripe, getRazorpay, paymentIntentRef, errorMessage } from "../utils/payments.js";
import { markPaid, cancelUnpaidOrder, markRefundProcessed, markRefundFailed } from "../services/orderService.js";

// Payment services call these when something happens to a payment, whether or not the
// customer comes back to the store. They are the source of truth for payment status;
// the /verify pages only give the customer a quick answer.
//
// Both need the request body exactly as sent (to check the signature), so app.js mounts
// them before express.json(). They answer 2xx once an event is handled or ignored, and
// 5xx when handling failed, so the service sends it again later.

// A payment for an order we no longer have (it was removed as unpaid just before the
// payment went through): the money goes straight back. Failures are only logged, since
// the payment service keeps resending the event otherwise.
const refundOrphanPayment = async (description, refund) => {
    try {
        await refund();
        console.warn(`Refunded a payment for an order that no longer exists (${description})`);
    } catch (error) {
        console.error(`Could not refund a payment for an order that no longer exists (${description}). Refund it by hand:`, errorMessage(error));
    }
};

// ---------- Stripe ----------

// The order a checkout session belongs to. Looked up by session id; the order id in the
// metadata covers a webhook that arrives before the session id was saved.
const orderForSession = (session) => {
    const orderId = session.metadata?.orderId;
    const filters = [{ stripeSessionId: session.id }];
    if (mongoose.isValidObjectId(orderId)) filters.push({ _id: orderId, stripeSessionId: { $exists: false } });
    return orderModel.findOne({ $or: filters });
};

const stripeRefundStatus = async (refund) => {
    if (!refund?.id) return;
    const filter = { "refund.gatewayRefundId": String(refund.id) };
    if (refund.status === "succeeded") await markRefundProcessed(filter);
    if (refund.status === "failed" || refund.status === "canceled") {
        await markRefundFailed(filter, `Stripe: ${refund.failure_reason || refund.status}`);
    }
};

const handleStripeEvent = async (event) => {
    const object = event.data.object;
    switch (event.type) {
        case "checkout.session.completed":
        case "checkout.session.async_payment_succeeded": {
            if (object.payment_status !== "paid") return;
            const order = await orderForSession(object);
            if (order) {
                await markPaid(order._id, paymentIntentRef(object));
            } else if (object.payment_intent) {
                await refundOrphanPayment(`Stripe session ${object.id}`, () =>
                    getStripe().refunds.create({ payment_intent: String(object.payment_intent) }, { idempotencyKey: `orphan-${object.id}` }),
                );
            }
            return;
        }
        case "checkout.session.expired":
        case "checkout.session.async_payment_failed": {
            const order = await orderForSession(object);
            if (order && !order.payment) await cancelUnpaidOrder(order._id);
            return;
        }
        case "refund.created":
        case "refund.updated":
            return stripeRefundStatus(object);
        default:
            // Other events are ignored; choose only the ones above in the Stripe dashboard
            return;
    }
};

export const stripeWebhook = async (req, res) => {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret) {
        return res.status(503).json({ received: false, message: "Stripe webhooks are not configured" });
    }

    let event;
    try {
        event = getStripe().webhooks.constructEvent(req.body, req.headers["stripe-signature"], secret);
    } catch (error) {
        console.log("Stripe webhook signature check failed:", error.message);
        return res.status(400).json({ received: false, message: "Invalid signature" });
    }

    try {
        await handleStripeEvent(event);
        res.json({ received: true });
    } catch (error) {
        console.log(`Stripe webhook ${event.type} failed:`, error);
        res.status(500).json({ received: false });
    }
};

// ---------- Razorpay ----------

// Razorpay signs the raw body with the webhook secret set in its dashboard
const validRazorpaySignature = (body, signature, secret) => {
    if (!signature || !Buffer.isBuffer(body)) return false;
    const expected = Buffer.from(crypto.createHmac("sha256", secret).update(body).digest("hex"));
    const received = Buffer.from(String(signature));
    return expected.length === received.length && crypto.timingSafeEqual(expected, received);
};

const handleRazorpayEvent = async (event) => {
    const payload = event.payload || {};
    switch (event.event) {
        case "order.paid": {
            const payment = payload.payment?.entity;
            const razorpayOrderId = payload.order?.entity?.id || payment?.order_id;
            if (!razorpayOrderId) return;
            const order = await orderModel.findOne({ razorpayOrderId });
            if (order) {
                await markPaid(order._id, payment?.id ? { razorpayPaymentId: payment.id } : {});
            } else if (payment?.id) {
                await refundOrphanPayment(`Razorpay payment ${payment.id}`, () => getRazorpay().payments.refund(payment.id, {}));
            }
            return;
        }
        case "refund.processed":
        case "refund.failed": {
            const refundId = payload.refund?.entity?.id;
            if (!refundId) return;
            const filter = { "refund.gatewayRefundId": String(refundId) };
            if (event.event === "refund.processed") await markRefundProcessed(filter);
            else await markRefundFailed(filter, "Razorpay could not process the refund");
            return;
        }
        default:
            return;
    }
};

export const razorpayWebhook = async (req, res) => {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret) {
        return res.status(503).json({ received: false, message: "Razorpay webhooks are not configured" });
    }
    if (!validRazorpaySignature(req.body, req.headers["x-razorpay-signature"], secret)) {
        console.log("Razorpay webhook signature check failed");
        return res.status(400).json({ received: false, message: "Invalid signature" });
    }

    let event;
    try {
        event = JSON.parse(req.body.toString("utf8"));
    } catch {
        return res.status(400).json({ received: false, message: "Invalid JSON" });
    }

    try {
        await handleRazorpayEvent(event);
        res.json({ received: true });
    } catch (error) {
        console.log(`Razorpay webhook ${event.event} failed:`, error);
        res.status(500).json({ received: false });
    }
};
