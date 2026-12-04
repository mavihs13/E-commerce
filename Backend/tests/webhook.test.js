import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import crypto from "node:crypto";
import orderModel from "../models/orderModel.js";
import userModel from "../models/userModel.js";
import productModel from "../models/productModel.js";
import { api, registerUser, adminToken, createProduct, address, cartItem } from "./helpers.js";

// Stripe calls are mocked, but signatures are checked with Stripe's real code
const stripe = vi.hoisted(() => ({
    checkout: { sessions: { create: vi.fn(), retrieve: vi.fn(), expire: vi.fn() } },
    refunds: { create: vi.fn() },
    webhooks: null,
}));
vi.mock("stripe", async (importOriginal) => {
    const { default: RealStripe } = await importOriginal();
    stripe.webhooks = new RealStripe("sk_test_dummy").webhooks;
    return {
        default: class {
            constructor() {
                return stripe;
            }
        },
    };
});

const razorpay = vi.hoisted(() => ({
    orders: { create: vi.fn(), fetch: vi.fn(), fetchPayments: vi.fn() },
    payments: { refund: vi.fn() },
}));
vi.mock("razorpay", () => ({
    default: class {
        constructor() {
            return razorpay;
        }
    },
}));

const STRIPE_SECRET = "whsec_test_secret";
const RAZORPAY_SECRET = "rzp_webhook_secret";

let user;
let product;

const stockOf = async (size) => (await productModel.findById(product._id)).sizes.find((entry) => entry.size === size).stock;

const stripeEvent = (type, object, secret = STRIPE_SECRET) => {
    const payload = JSON.stringify({ id: `evt_${type}`, object: "event", type, data: { object } });
    const signature = stripe.webhooks.generateTestHeaderString({ payload, secret });
    return api().post("/api/webhook/stripe").set("stripe-signature", signature).set("content-type", "application/json").send(payload);
};

const razorpayEvent = (event, payload, secret = RAZORPAY_SECRET) => {
    const body = JSON.stringify({ entity: "event", event, payload });
    const signature = crypto.createHmac("sha256", secret).update(body).digest("hex");
    return api().post("/api/webhook/razorpay").set("x-razorpay-signature", signature).set("content-type", "application/json").send(body);
};

const placeStripe = async () => {
    stripe.checkout.sessions.create.mockResolvedValue({ id: "cs_1", url: "https://stripe.test/cs_1" });
    await api().post("/api/order/stripe").set("token", user.token).send({ items: [cartItem(product, "M", 2)], address });
    return orderModel.findOne({ stripeSessionId: "cs_1" });
};

const placeRazorpay = async () => {
    razorpay.orders.create.mockResolvedValue({ id: "order_rp_1" });
    await api().post("/api/order/razorpay").set("token", user.token).send({ items: [cartItem(product, "M", 2)], address });
    return orderModel.findOne({ razorpayOrderId: "order_rp_1" });
};

const paidSession = (overrides = {}) => ({
    id: "cs_1",
    object: "checkout.session",
    payment_status: "paid",
    status: "complete",
    payment_intent: "pi_1",
    metadata: {},
    ...overrides,
});

beforeEach(async () => {
    vi.clearAllMocks();
    process.env.STRIPE_WEBHOOK_SECRET = STRIPE_SECRET;
    process.env.RAZORPAY_WEBHOOK_SECRET = RAZORPAY_SECRET;
    user = await registerUser();
    product = await createProduct({ price: 500 });
    await userModel.updateOne({ _id: user.userId }, { cartData: { [product._id]: { M: 2 } } });
});

afterEach(() => {
    delete process.env.STRIPE_WEBHOOK_SECRET;
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
});

describe("Stripe webhook", () => {
    it("marks the order paid even if the customer never comes back", async () => {
        const order = await placeStripe();

        const res = await stripeEvent("checkout.session.completed", paidSession({ metadata: { orderId: String(order._id) } }));

        expect(res.status).toBe(200);
        expect(res.body).toEqual({ received: true });
        const paid = await orderModel.findById(order._id);
        expect(paid).toMatchObject({ payment: true, stripePaymentIntentId: "pi_1" });
        expect((await userModel.findById(user.userId)).cartData).toEqual({});
    });

    it("is safe to receive twice, and after the customer's own check", async () => {
        const order = await placeStripe();
        stripe.checkout.sessions.retrieve.mockResolvedValue(paidSession({ payment_intent: null }));
        await api().post("/api/order/verifyStripe").set("token", user.token).send({ orderId: String(order._id) });

        await stripeEvent("checkout.session.completed", paidSession());
        await stripeEvent("checkout.session.completed", paidSession());

        const paid = await orderModel.findById(order._id);
        expect(paid.payment).toBe(true);
        // The webhook filled in the payment reference the first check didn't have
        expect(paid.stripePaymentIntentId).toBe("pi_1");
    });

    it("ignores a completed checkout that isn't paid yet", async () => {
        const order = await placeStripe();
        await stripeEvent("checkout.session.completed", paidSession({ payment_status: "unpaid" }));
        expect((await orderModel.findById(order._id)).payment).toBe(false);
    });

    it("removes the order when the checkout expires and returns the stock", async () => {
        const order = await placeStripe();
        expect(await stockOf("M")).toBe(8);

        await stripeEvent("checkout.session.expired", paidSession({ payment_status: "unpaid", status: "expired" }));

        expect(await orderModel.findById(order._id)).toBeNull();
        expect(await stockOf("M")).toBe(10);
    });

    it("refunds a payment for an order that was already removed", async () => {
        stripe.refunds.create.mockResolvedValue({ id: "re_orphan", status: "succeeded" });
        const res = await stripeEvent("checkout.session.completed", paidSession({ id: "cs_gone", payment_intent: "pi_gone" }));
        expect(res.status).toBe(200);
        expect(stripe.refunds.create).toHaveBeenCalledWith({ payment_intent: "pi_gone" }, { idempotencyKey: "orphan-cs_gone" });
    });

    it("records when a refund goes through", async () => {
        const order = await placeStripe();
        await orderModel.updateOne(
            { _id: order._id },
            { status: "Cancelled", payment: true, refund: { method: "stripe", status: "pending", amount: 1010, gatewayRefundId: "re_5" } },
        );

        await stripeEvent("refund.updated", { id: "re_5", object: "refund", status: "succeeded" });

        const refunded = await orderModel.findById(order._id);
        expect(refunded.refund).toMatchObject({ status: "processed" });
        expect(refunded.refund.processedAt).toBeInstanceOf(Date);
    });

    it("records when a refund fails", async () => {
        const order = await placeStripe();
        await orderModel.updateOne(
            { _id: order._id },
            { status: "Cancelled", payment: true, refund: { method: "stripe", status: "pending", amount: 1010, gatewayRefundId: "re_6" } },
        );

        await stripeEvent("refund.updated", { id: "re_6", object: "refund", status: "failed", failure_reason: "expired_or_canceled_card" });

        expect((await orderModel.findById(order._id)).refund).toMatchObject({ status: "failed", error: "Stripe: expired_or_canceled_card" });
    });

    it("rejects an event signed with another secret", async () => {
        const order = await placeStripe();
        const res = await stripeEvent("checkout.session.completed", paidSession(), "whsec_attacker");
        expect(res.status).toBe(400);
        expect((await orderModel.findById(order._id)).payment).toBe(false);
    });

    it("rejects an unsigned event", async () => {
        const res = await api()
            .post("/api/webhook/stripe")
            .set("content-type", "application/json")
            .send(JSON.stringify({ type: "checkout.session.completed", data: { object: paidSession() } }));
        expect(res.status).toBe(400);
    });

    it("is switched off without a webhook secret", async () => {
        delete process.env.STRIPE_WEBHOOK_SECRET;
        const res = await stripeEvent("checkout.session.completed", paidSession());
        expect(res.status).toBe(503);
    });

    it("asks Stripe to resend when handling fails", async () => {
        await placeStripe();
        const spy = vi.spyOn(orderModel, "findOneAndUpdate").mockRejectedValueOnce(new Error("database down"));
        const res = await stripeEvent("checkout.session.completed", paidSession());
        spy.mockRestore();
        expect(res.status).toBe(500);
    });
});

describe("Razorpay webhook", () => {
    const orderPaid = (paymentId = "pay_1", razorpayOrderId = "order_rp_1") => ({
        payment: { entity: { id: paymentId, order_id: razorpayOrderId, status: "captured" } },
        order: { entity: { id: razorpayOrderId, status: "paid" } },
    });

    it("marks the order paid and keeps the payment id", async () => {
        const order = await placeRazorpay();

        const res = await razorpayEvent("order.paid", orderPaid());

        expect(res.status).toBe(200);
        expect(await orderModel.findById(order._id)).toMatchObject({ payment: true, razorpayPaymentId: "pay_1" });
    });

    it("refunds a payment for an order that was already removed", async () => {
        razorpay.payments.refund.mockResolvedValue({ id: "rfnd_x" });
        const res = await razorpayEvent("order.paid", orderPaid("pay_gone", "order_gone"));
        expect(res.status).toBe(200);
        expect(razorpay.payments.refund).toHaveBeenCalledWith("pay_gone", {});
    });

    it("still answers 200 when that refund fails, so the event isn't resent forever", async () => {
        razorpay.payments.refund.mockRejectedValue({ error: { description: "already refunded" } });
        const res = await razorpayEvent("order.paid", orderPaid("pay_gone", "order_gone"));
        expect(res.status).toBe(200);
    });

    it("records processed and failed refunds", async () => {
        const order = await placeRazorpay();
        await orderModel.updateOne(
            { _id: order._id },
            { status: "Cancelled", payment: true, refund: { method: "razorpay", status: "pending", amount: 1010, gatewayRefundId: "rfnd_1" } },
        );

        await razorpayEvent("refund.processed", { refund: { entity: { id: "rfnd_1", status: "processed" } } });
        expect((await orderModel.findById(order._id)).refund.status).toBe("processed");

        // A late "failed" doesn't undo a processed refund
        await razorpayEvent("refund.failed", { refund: { entity: { id: "rfnd_1", status: "failed" } } });
        expect((await orderModel.findById(order._id)).refund.status).toBe("processed");
    });

    it("ignores refund events without a refund id", async () => {
        const order = await placeRazorpay();
        await orderModel.updateOne(
            { _id: order._id },
            { status: "Cancelled", payment: true, refund: { method: "razorpay", status: "pending", amount: 1010, gatewayRefundId: "rfnd_1" } },
        );
        const res = await razorpayEvent("refund.processed", {});
        expect(res.status).toBe(200);
        expect((await orderModel.findById(order._id)).refund.status).toBe("pending");
    });

    it("rejects a forged signature", async () => {
        const order = await placeRazorpay();
        const res = await razorpayEvent("order.paid", orderPaid(), "wrong_secret");
        expect(res.status).toBe(400);
        expect((await orderModel.findById(order._id)).payment).toBe(false);
    });

    it("is switched off without a webhook secret", async () => {
        delete process.env.RAZORPAY_WEBHOOK_SECRET;
        const res = await razorpayEvent("order.paid", orderPaid());
        expect(res.status).toBe(503);
    });
});

describe("cleanup job URL", () => {
    afterEach(() => {
        delete process.env.CRON_SECRET;
    });

    it("runs with the right secret", async () => {
        process.env.CRON_SECRET = "cron-secret-value";
        const res = await api().get("/api/cron/expire-orders").set("authorization", "Bearer cron-secret-value");
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ success: true, checked: 0, removed: 0, paid: 0, failed: 0 });
    });

    it("refuses a wrong secret", async () => {
        process.env.CRON_SECRET = "cron-secret-value";
        const res = await api().get("/api/cron/expire-orders").set("authorization", "Bearer guess");
        expect(res.status).toBe(401);
    });

    it("is switched off without CRON_SECRET", async () => {
        const res = await api().get("/api/cron/expire-orders");
        expect(res.status).toBe(404);
    });

    it("isn't reachable with an admin login instead", async () => {
        process.env.CRON_SECRET = "cron-secret-value";
        const res = await api().get("/api/cron/expire-orders").set("token", adminToken());
        expect(res.status).toBe(401);
    });
});
