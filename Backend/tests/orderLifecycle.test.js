import { describe, it, expect, beforeEach, vi } from "vitest";
import orderModel from "../models/orderModel.js";
import productModel from "../models/productModel.js";
import { api, registerUser, adminToken, createProduct, address, cartItem } from "./helpers.js";
import { expireUnpaidOrders } from "../services/orderService.js";
import { UNPAID_ORDER_LIFETIME } from "../utils/orderStatus.js";

const stripe = vi.hoisted(() => ({
    checkout: { sessions: { create: vi.fn(), retrieve: vi.fn(), expire: vi.fn() } },
    refunds: { create: vi.fn() },
}));
vi.mock("stripe", () => ({
    default: class {
        constructor() {
            return stripe;
        }
    },
}));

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

const email = vi.hoisted(() => ({ sendEmail: vi.fn() }));
vi.mock("../utils/email.js", async (importOriginal) => ({ ...(await importOriginal()), sendEmail: email.sendEmail }));

let user;
let product;

const post = (path, body, token = user.token) => api().post(`/api/order/${path}`).set("token", token).send(body);
const admin = (path, body) => post(path, body, adminToken());

const stockOf = async (size) => (await productModel.findById(product._id)).sizes.find((entry) => entry.size === size).stock;
const subjects = () => email.sendEmail.mock.calls.map(([message]) => message.subject);

// A cash on delivery order for 2 x M (stock goes from 10 to 8)
const placeCod = async () => {
    await post("place", { items: [cartItem(product, "M", 2)], address });
    return orderModel.findOne({ userId: user.userId }).sort({ date: -1 });
};

// A Stripe order that has been paid
const placePaidStripe = async () => {
    stripe.checkout.sessions.create.mockResolvedValue({ id: "cs_1", url: "https://stripe.test/cs_1" });
    await post("stripe", { items: [cartItem(product, "M", 2)], address });
    const order = await orderModel.findOne({ userId: user.userId });
    stripe.checkout.sessions.retrieve.mockResolvedValue({ id: "cs_1", payment_status: "paid", status: "complete", payment_intent: "pi_1" });
    await post("verifyStripe", { orderId: String(order._id) });
    return orderModel.findById(order._id);
};

const setStatus = (order, status) => admin("status", { orderId: String(order._id), status });

const deliver = async (order, deliveredAt) => {
    await setStatus(order, "Delivered");
    if (deliveredAt) {
        await orderModel.updateOne({ _id: order._id, "statusHistory.status": "Delivered" }, { $set: { "statusHistory.$.at": deliveredAt } });
    }
    return orderModel.findById(order._id);
};

beforeEach(async () => {
    vi.clearAllMocks();
    user = await registerUser();
    product = await createProduct({ price: 500 });
});

describe("status history", () => {
    it("records each status change with its time", async () => {
        const order = await placeCod();
        expect(order.statusHistory.map((entry) => entry.status)).toEqual(["Order Placed"]);

        await setStatus(order, "Packing");
        await setStatus(order, "Shipped");

        const updated = await orderModel.findById(order._id);
        expect(updated.status).toBe("Shipped");
        expect(updated.statusHistory.map((entry) => entry.status)).toEqual(["Order Placed", "Packing", "Shipped"]);
        expect(updated.statusHistory[2].at).toBeInstanceOf(Date);
    });

    it("does not add a history entry when the status stays the same", async () => {
        const order = await placeCod();
        const res = await setStatus(order, "Order Placed");
        expect(res.body.success).toBe(true);
        expect((await orderModel.findById(order._id)).statusHistory).toHaveLength(1);
    });

    it("marks cash on delivery orders paid when delivered", async () => {
        const order = await placeCod();
        expect(order.payment).toBe(false);
        const delivered = await deliver(order);
        expect(delivered.payment).toBe(true);
        expect(delivered.paidAt).toBeInstanceOf(Date);
    });

    it("won't move an online order that hasn't been paid", async () => {
        stripe.checkout.sessions.create.mockResolvedValue({ id: "cs_1", url: "u" });
        await post("stripe", { items: [cartItem(product, "M", 1)], address });
        const order = await orderModel.findOne();

        const res = await setStatus(order, "Shipped");

        expect(res.body).toEqual({ success: false, message: "This order hasn't been paid yet" });
    });

    it("won't change a cancelled order", async () => {
        const order = await placeCod();
        await post("cancel", { orderId: String(order._id) });
        const res = await setStatus(order, "Shipped");
        expect(res.body).toEqual({ success: false, message: "This order is cancelled, so its status can't be changed" });
    });

    it("only accepts delivery steps from the admin", async () => {
        const order = await placeCod();
        const res = await setStatus(order, "Returned");
        expect(res.body).toEqual({ success: false, message: "status: Invalid status" });
    });

    it("lists orders for the admin newest first", async () => {
        const first = await placeCod();
        await orderModel.updateOne({ _id: first._id }, { date: Date.now() - 60000 });
        const second = await placeCod();
        const res = await admin("list", {});
        expect(res.body.orders.map((order) => order._id)).toEqual([String(second._id), String(first._id)]);
    });
});

describe("what customers see", () => {
    it("hides payment references and says what can be done with each order", async () => {
        await placePaidStripe();

        const [order] = (await post("userorders", {})).body.orders;

        expect(order.stripeSessionId).toBeUndefined();
        expect(order.stripePaymentIntentId).toBeUndefined();
        expect(order).toMatchObject({ payment: true, canCancel: true, canReturn: false, returnBy: null });
        expect(order.statusHistory[0].status).toBe("Order Placed");
    });

    it("offers a return for 7 days after delivery", async () => {
        const order = await placeCod();
        await deliver(order);

        const [shown] = (await post("userorders", {})).body.orders;

        expect(shown).toMatchObject({ canCancel: false, canReturn: true });
        const days = (new Date(shown.returnBy) - Date.now()) / 86400000;
        expect(days).toBeGreaterThan(6.9);
        expect(days).toBeLessThanOrEqual(7);
    });
});

describe("customer cancels", () => {
    it("cancels a cash on delivery order and puts the stock back", async () => {
        const order = await placeCod();
        expect(await stockOf("M")).toBe(8);

        const res = await post("cancel", { orderId: String(order._id), reason: "Ordered the wrong size" });

        expect(res.body).toMatchObject({ success: true, message: "Order cancelled" });
        expect(res.body.order).toMatchObject({ status: "Cancelled", canCancel: false });
        const cancelled = await orderModel.findById(order._id);
        expect(cancelled).toMatchObject({ status: "Cancelled", cancelledBy: "customer", cancelReason: "Ordered the wrong size" });
        expect(cancelled.refund).toBeUndefined();
        expect(cancelled.statusHistory.at(-1)).toMatchObject({ status: "Cancelled", note: "Ordered the wrong size" });
        expect(await stockOf("M")).toBe(10);
        expect(subjects()).toContain(`Order ${String(order._id).slice(-8).toUpperCase()} was cancelled`);
    });

    it("refunds a paid Stripe order in full", async () => {
        const order = await placePaidStripe();
        expect(order.stripePaymentIntentId).toBe("pi_1");
        stripe.refunds.create.mockResolvedValue({ id: "re_1", status: "succeeded" });

        const res = await post("cancel", { orderId: String(order._id) });

        expect(res.body.message).toBe("Order cancelled. Your refund has been started.");
        expect(stripe.refunds.create).toHaveBeenCalledWith({ payment_intent: "pi_1", metadata: { orderId: String(order._id) } });
        const cancelled = await orderModel.findById(order._id);
        expect(cancelled.refund).toMatchObject({ method: "stripe", status: "processed", amount: 1010, gatewayRefundId: "re_1" });
        expect(res.body.order.refund.gatewayRefundId).toBeUndefined();
        expect(await stockOf("M")).toBe(10);
    });

    it("refunds a paid Razorpay order, finding the payment if it wasn't recorded", async () => {
        razorpay.orders.create.mockResolvedValue({ id: "order_rp_1" });
        await post("razorpay", { items: [cartItem(product, "M", 2)], address });
        const placed = await orderModel.findOne();
        // Paid, as found out when the customer closed the window: no payment id on record
        razorpay.orders.fetch.mockResolvedValue({ id: "order_rp_1", status: "paid" });
        await post("verifyRazorpay", { orderId: String(placed._id) });

        razorpay.orders.fetchPayments.mockResolvedValue({ items: [{ id: "pay_failed", status: "failed" }, { id: "pay_ok", status: "captured" }] });
        razorpay.payments.refund.mockResolvedValue({ id: "rfnd_1", status: "pending" });

        await post("cancel", { orderId: String(placed._id) });

        expect(razorpay.payments.refund).toHaveBeenCalledWith("pay_ok", { amount: 101000, notes: { orderId: String(placed._id) } });
        const cancelled = await orderModel.findById(placed._id);
        expect(cancelled.razorpayPaymentId).toBe("pay_ok");
        expect(cancelled.refund).toMatchObject({ method: "razorpay", status: "pending", gatewayRefundId: "rfnd_1" });
    });

    it("keeps the cancellation when the refund fails, for the admin to retry", async () => {
        const order = await placePaidStripe();
        stripe.refunds.create.mockRejectedValueOnce(new Error("Stripe is down"));

        await post("cancel", { orderId: String(order._id) });

        let cancelled = await orderModel.findById(order._id);
        expect(cancelled.status).toBe("Cancelled");
        expect(cancelled.refund).toMatchObject({ status: "failed", error: "Stripe is down" });

        stripe.refunds.create.mockResolvedValue({ id: "re_2", status: "succeeded" });
        const res = await admin("refund", { orderId: String(order._id) });

        expect(res.body).toMatchObject({ success: true, message: "Refund sent" });
        cancelled = await orderModel.findById(order._id);
        expect(cancelled.refund).toMatchObject({ status: "processed", gatewayRefundId: "re_2" });
        expect(cancelled.refund.error).toBeUndefined();
        expect(subjects()).toContain(`Refund for order ${String(order._id).slice(-8).toUpperCase()}`);
    });

    it("can't cancel once the order has shipped", async () => {
        const order = await placeCod();
        await setStatus(order, "Shipped");

        const res = await post("cancel", { orderId: String(order._id) });

        expect(res.body).toEqual({ success: false, message: "This order has already shipped, so it can't be cancelled. You can return it after it arrives." });
        expect(await stockOf("M")).toBe(8);
    });

    it("can't cancel twice, so stock is returned once", async () => {
        const order = await placeCod();
        const results = await Promise.all([
            post("cancel", { orderId: String(order._id) }),
            post("cancel", { orderId: String(order._id) }),
        ]);
        expect(results.filter((res) => res.body.success)).toHaveLength(1);
        expect(await stockOf("M")).toBe(10);
    });

    it("can't cancel someone else's order", async () => {
        const order = await placeCod();
        const other = await registerUser();
        const res = await post("cancel", { orderId: String(order._id) }, other.token);
        expect(res.body).toEqual({ success: false, message: "Order not found" });
        expect((await orderModel.findById(order._id)).status).toBe("Order Placed");
    });

    it("can't cancel an online order that is waiting for payment", async () => {
        stripe.checkout.sessions.create.mockResolvedValue({ id: "cs_1", url: "u" });
        await post("stripe", { items: [cartItem(product, "M", 1)], address });
        const order = await orderModel.findOne();
        const res = await post("cancel", { orderId: String(order._id) });
        expect(res.body.message).toMatch(/still waiting for payment/);
    });
});

describe("store cancels", () => {
    it("cancels with a reason the customer is told", async () => {
        const order = await placeCod();
        await setStatus(order, "Shipped");

        const res = await admin("admin-cancel", { orderId: String(order._id), reason: "Lost by the courier" });

        expect(res.body.success).toBe(true);
        const cancelled = await orderModel.findById(order._id);
        expect(cancelled).toMatchObject({ status: "Cancelled", cancelledBy: "store", cancelReason: "Lost by the courier" });
        expect(await stockOf("M")).toBe(10);
        const message = email.sendEmail.mock.calls.at(-1)[0];
        expect(message.text).toContain("we had to cancel");
        expect(message.text).toContain("Lost by the courier");
    });

    it("needs a reason", async () => {
        const order = await placeCod();
        const res = await admin("admin-cancel", { orderId: String(order._id), reason: " " });
        expect(res.body).toEqual({ success: false, message: "reason: Required" });
    });

    it("can't cancel a delivered order", async () => {
        const order = await placeCod();
        await deliver(order);
        const res = await admin("admin-cancel", { orderId: String(order._id), reason: "Changed our mind" });
        expect(res.body).toEqual({ success: false, message: "This order is delivered, so it can't be cancelled" });
    });

    it("is admin only", async () => {
        const order = await placeCod();
        const res = await post("admin-cancel", { orderId: String(order._id), reason: "x" });
        expect(res.body).toMatchObject({ success: false, authFailed: true });
    });
});

describe("returns", () => {
    it("lets the customer ask within 7 days of delivery", async () => {
        const order = await deliver(await placeCod());

        const res = await post("return", { orderId: String(order._id), reason: "Too small" });

        expect(res.body).toMatchObject({ success: true });
        expect(res.body.order).toMatchObject({ status: "Return requested", canReturn: false });
        const requested = await orderModel.findById(order._id);
        expect(requested.returnRequest).toMatchObject({ status: "requested", reason: "Too small" });
    });

    it("refuses after the return window", async () => {
        const order = await deliver(await placeCod(), new Date(Date.now() - 8 * 86400000));
        const res = await post("return", { orderId: String(order._id), reason: "Too small" });
        expect(res.body.message).toMatch(/^The return window for this order closed on /);
    });

    it("refuses orders that weren't delivered", async () => {
        const order = await placeCod();
        const res = await post("return", { orderId: String(order._id), reason: "Too small" });
        expect(res.body).toEqual({ success: false, message: "Only delivered orders can be returned" });
    });

    it("needs a reason", async () => {
        const order = await deliver(await placeCod());
        const res = await post("return", { orderId: String(order._id), reason: "" });
        expect(res.body).toEqual({ success: false, message: "reason: Required" });
    });

    it("approving restocks the items and records a cash refund for the shop to pay", async () => {
        const order = await deliver(await placeCod());
        await post("return", { orderId: String(order._id), reason: "Too small" });

        const res = await admin("return/decide", { orderId: String(order._id), approve: true, note: "Pickup on Monday" });

        expect(res.body).toMatchObject({ success: true, message: "Return approved" });
        let returned = await orderModel.findById(order._id);
        expect(returned.status).toBe("Returned");
        expect(returned.returnRequest).toMatchObject({ status: "approved", note: "Pickup on Monday" });
        expect(returned.refund).toMatchObject({ method: "manual", status: "pending", amount: 1010 });
        expect(await stockOf("M")).toBe(10);

        // The shop pays the customer back and records it
        const marked = await admin("refund", { orderId: String(order._id) });
        expect(marked.body).toMatchObject({ success: true, message: "Refund marked as paid" });
        returned = await orderModel.findById(order._id);
        expect(returned.refund.status).toBe("processed");
        expect((await admin("refund", { orderId: String(order._id) })).body.message).toBe("This order is already refunded");
    });

    it("approving refunds an online payment", async () => {
        const order = await deliver(await placePaidStripe());
        await post("return", { orderId: String(order._id), reason: "Damaged" });
        stripe.refunds.create.mockResolvedValue({ id: "re_9", status: "pending" });

        await admin("return/decide", { orderId: String(order._id), approve: true });

        const returned = await orderModel.findById(order._id);
        expect(returned.refund).toMatchObject({ method: "stripe", status: "pending", gatewayRefundId: "re_9" });
    });

    it("rejecting puts the order back to delivered and doesn't allow asking again", async () => {
        const order = await deliver(await placeCod());
        await post("return", { orderId: String(order._id), reason: "Changed my mind" });

        const res = await admin("return/decide", { orderId: String(order._id), approve: false, note: "The tags were removed" });

        expect(res.body).toMatchObject({ success: true, message: "Return rejected" });
        const rejected = await orderModel.findById(order._id);
        expect(rejected.status).toBe("Delivered");
        expect(rejected.returnRequest).toMatchObject({ status: "rejected", note: "The tags were removed" });
        expect(rejected.statusHistory.at(-1).status).toBe("Return rejected");
        expect(await stockOf("M")).toBe(8);

        const again = await post("return", { orderId: String(order._id), reason: "Please" });
        expect(again.body).toEqual({ success: false, message: "A return was already requested for this order" });
    });

    it("can only decide a waiting request once", async () => {
        const order = await deliver(await placeCod());
        await post("return", { orderId: String(order._id), reason: "Too small" });
        await admin("return/decide", { orderId: String(order._id), approve: true });
        const res = await admin("return/decide", { orderId: String(order._id), approve: true });
        expect(res.body).toEqual({ success: false, message: "There is no return request waiting on this order" });
        expect(await stockOf("M")).toBe(10);
    });
});

describe("order emails", () => {
    it("confirms cash on delivery orders with the items and total", async () => {
        const order = await placeCod();
        const [message] = email.sendEmail.mock.calls.at(-1);
        expect(message).toMatchObject({ to: user.email, subject: `Order ${String(order._id).slice(-8).toUpperCase()} confirmed` });
        expect(message.text).toContain("2 × Cotton Shirt, size M: ₹1,000");
        expect(message.text).toContain("Total: ₹1,010");
        expect(message.text).toContain("pay ₹1,010 in cash");
        expect(message.html).toContain("/orders");
    });

    it("confirms online orders only once they are paid", async () => {
        stripe.checkout.sessions.create.mockResolvedValue({ id: "cs_1", url: "u" });
        await post("stripe", { items: [cartItem(product, "M", 1)], address });
        expect(email.sendEmail).not.toHaveBeenCalled();

        const order = await orderModel.findOne();
        stripe.checkout.sessions.retrieve.mockResolvedValue({ id: "cs_1", payment_status: "paid", status: "complete" });
        await post("verifyStripe", { orderId: String(order._id) });
        await post("verifyStripe", { orderId: String(order._id) });

        expect(subjects()).toEqual([`Order ${String(order._id).slice(-8).toUpperCase()} confirmed`]);
    });

    it("tells the customer when the order ships, is out for delivery and is delivered", async () => {
        const order = await placeCod();
        email.sendEmail.mockClear();
        for (const status of ["Packing", "Shipped", "Out for delivery", "Delivered"]) {
            await setStatus(order, status);
        }
        const number = String(order._id).slice(-8).toUpperCase();
        expect(subjects()).toEqual([
            `Order ${number} has shipped`,
            `Order ${number} is out for delivery`,
            `Order ${number} was delivered`,
        ]);
    });

    it("doesn't fail the order when the email can't be sent", async () => {
        email.sendEmail.mockRejectedValue(new Error("SMTP down"));
        const res = await post("place", { items: [cartItem(product, "M", 1)], address });
        expect(res.body.success).toBe(true);
        expect(await orderModel.countDocuments()).toBe(1);
        email.sendEmail.mockReset();
    });
});

describe("removing abandoned online orders", () => {
    const placeStripe = async (sessionId, minutesAgo) => {
        stripe.checkout.sessions.create.mockResolvedValue({ id: sessionId, url: "u" });
        await post("stripe", { items: [cartItem(product, "M", 1)], address });
        const order = await orderModel.findOne({ stripeSessionId: sessionId });
        await orderModel.updateOne({ _id: order._id }, { date: Date.now() - minutesAgo * 60000 });
        return order;
    };

    it("asks Stripe to close the checkout for 30 minutes plus a margin", async () => {
        await placeStripe("cs_x", 0);
        const { expires_at } = stripe.checkout.sessions.create.mock.calls[0][0];
        const minutes = (expires_at * 1000 - Date.now()) / 60000;
        expect(minutes).toBeGreaterThan(30);
        expect(minutes).toBeLessThan(32);
    });

    it("removes unpaid orders older than 30 minutes and returns their stock", async () => {
        const old = await placeStripe("cs_old", 45);
        const fresh = await placeStripe("cs_new", 5);
        await placeCod();
        await orderModel.updateMany({ paymentMethod: "COD" }, { date: Date.now() - 3 * 3600000 });
        stripe.checkout.sessions.retrieve.mockResolvedValue({ id: "cs_old", payment_status: "unpaid", status: "open" });
        expect(await stockOf("M")).toBe(6);

        const result = await expireUnpaidOrders();

        expect(result).toEqual({ checked: 1, removed: 1, paid: 0, failed: 0 });
        expect(stripe.checkout.sessions.expire).toHaveBeenCalledWith("cs_old");
        expect(await orderModel.findById(old._id)).toBeNull();
        expect(await orderModel.findById(fresh._id)).not.toBeNull();
        expect(await orderModel.countDocuments({ paymentMethod: "COD" })).toBe(1);
        expect(await stockOf("M")).toBe(7);
    });

    it("keeps an order that was paid after all", async () => {
        const order = await placeStripe("cs_paid", 45);
        stripe.checkout.sessions.retrieve.mockResolvedValue({ id: "cs_paid", payment_status: "paid", status: "complete", payment_intent: "pi_7" });

        const result = await expireUnpaidOrders();

        expect(result).toMatchObject({ paid: 1, removed: 0 });
        expect(await orderModel.findById(order._id)).toMatchObject({ payment: true, stripePaymentIntentId: "pi_7" });
    });

    it("leaves orders for the next run when the payment service can't be reached", async () => {
        const order = await placeStripe("cs_err", 45);
        stripe.checkout.sessions.retrieve.mockRejectedValue(new Error("timeout"));

        const result = await expireUnpaidOrders();

        expect(result).toMatchObject({ failed: 1, removed: 0 });
        expect(await orderModel.findById(order._id)).not.toBeNull();
    });

    it("uses the 30 minute lifetime", () => {
        expect(UNPAID_ORDER_LIFETIME).toBe(30 * 60 * 1000);
    });
});
