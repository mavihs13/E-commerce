import Stripe from "stripe";
import Razorpay from "razorpay";

// Clients for the payment services, created on first use so the server still starts
// when one of them isn't configured.

let stripeClient = null;
export const getStripe = () => {
    if (!process.env.STRIPE_SECRET_KEY) {
        throw new Error("Stripe is not configured on the server");
    }
    if (!stripeClient) stripeClient = new Stripe(process.env.STRIPE_SECRET_KEY);
    return stripeClient;
};

let razorpayClient = null;
export const getRazorpay = () => {
    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
        throw new Error("Razorpay is not configured on the server");
    }
    if (!razorpayClient) {
        razorpayClient = new Razorpay({
            key_id: process.env.RAZORPAY_KEY_ID,
            key_secret: process.env.RAZORPAY_KEY_SECRET,
        });
    }
    return razorpayClient;
};

// The Razorpay SDK rejects with plain objects rather than Error instances
export const errorMessage = (error) => error?.message || error?.error?.description || "Something went wrong";

// Asks the payment service whether an unpaid online order was paid after all.
// An open Stripe checkout is closed first, so it can't be paid once the order is gone.
// Returns { paid, refs }, where refs are the payment references to store on the order.
export const checkGatewayPayment = async (order) => {
    if (order.paymentMethod === "Stripe") {
        if (!order.stripeSessionId) return { paid: false };
        const stripe = getStripe();
        const session = await stripe.checkout.sessions.retrieve(order.stripeSessionId);
        if (session.payment_status === "paid") {
            return { paid: true, refs: paymentIntentRef(session) };
        }
        if (session.status === "open") {
            await stripe.checkout.sessions.expire(session.id);
        }
        return { paid: false };
    }
    if (order.paymentMethod === "Razorpay") {
        if (!order.razorpayOrderId) return { paid: false };
        const razorpayOrder = await getRazorpay().orders.fetch(order.razorpayOrderId);
        return { paid: razorpayOrder.status === "paid", refs: {} };
    }
    return { paid: false };
};

export const paymentIntentRef = (session) =>
    session.payment_intent ? { stripePaymentIntentId: String(session.payment_intent.id || session.payment_intent) } : {};

// The captured Razorpay payment for an order, for orders marked paid without one on record
const capturedRazorpayPayment = async (razorpayOrderId) => {
    const payments = await getRazorpay().orders.fetchPayments(razorpayOrderId);
    const captured = (payments.items || []).find((payment) => payment.status === "captured");
    if (!captured) throw new Error("No captured Razorpay payment found for this order");
    return captured.id;
};

// Refunds an order's whole amount through the service it was paid with.
// Returns { id, status: "processed" | "pending", refs } or throws.
export const refundPayment = async (order) => {
    if (order.paymentMethod === "Stripe") {
        const stripe = getStripe();
        let refs = {};
        let paymentIntent = order.stripePaymentIntentId;
        if (!paymentIntent) {
            refs = paymentIntentRef(await stripe.checkout.sessions.retrieve(order.stripeSessionId));
            paymentIntent = refs.stripePaymentIntentId;
        }
        if (!paymentIntent) throw new Error("No Stripe payment found for this order");
        const refund = await stripe.refunds.create({ payment_intent: paymentIntent, metadata: { orderId: String(order._id) } });
        if (refund.status === "failed" || refund.status === "canceled") {
            throw new Error(`Stripe refused the refund (${refund.failure_reason || refund.status})`);
        }
        return { id: refund.id, status: refund.status === "succeeded" ? "processed" : "pending", refs };
    }

    if (order.paymentMethod === "Razorpay") {
        let refs = {};
        let paymentId = order.razorpayPaymentId;
        if (!paymentId) {
            paymentId = await capturedRazorpayPayment(order.razorpayOrderId);
            refs = { razorpayPaymentId: paymentId };
        }
        const refund = await getRazorpay().payments.refund(paymentId, {
            amount: Math.round(order.amount * 100),
            notes: { orderId: String(order._id) },
        });
        return { id: refund.id, status: refund.status === "processed" ? "processed" : "pending", refs };
    }

    throw new Error(`Can't refund ${order.paymentMethod} payments automatically`);
};
