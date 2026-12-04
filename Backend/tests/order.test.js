import { describe, it, expect, beforeEach, vi } from "vitest";
import crypto from "node:crypto";
import orderModel from "../models/orderModel.js";
import userModel from "../models/userModel.js";
import { api, registerUser, adminToken, createProduct, address, cartItem } from "./helpers.js";

const stripe = vi.hoisted(() => ({
    checkout: { sessions: { create: vi.fn(), retrieve: vi.fn(), expire: vi.fn() } },
}));
vi.mock("stripe", () => ({
    default: class {
        constructor() {
            return stripe;
        }
    },
}));

const razorpay = vi.hoisted(() => ({ orders: { create: vi.fn(), fetch: vi.fn() } }));
vi.mock("razorpay", () => ({
    default: class {
        constructor() {
            return razorpay;
        }
    },
}));

let user;
let product;

const post = (path, body, token = user.token) => api().post(`/api/order/${path}`).set("token", token).send(body);

// 2 x M at the real price of 500 + 10 delivery; the client claims a price of 1
const orderBody = () => ({ items: [cartItem(product, "M", 2)], address, amount: 1 });
const REAL_TOTAL = 500 * 2 + 10;

beforeEach(async () => {
    vi.clearAllMocks();
    user = await registerUser();
    product = await createProduct({ price: 500 });
});

describe("cash on delivery", () => {
    it("prices the order from the database, not the client", async () => {
        await userModel.findByIdAndUpdate(user.userId, { cartData: { [product._id]: { M: 2 } } });

        const res = await post("place", orderBody());

        expect(res.body).toEqual({ success: true, message: "order Placed" });
        const order = await orderModel.findOne({ userId: user.userId });
        expect(order.amount).toBe(REAL_TOTAL);
        expect(order.items[0]).toMatchObject({ name: "Cotton Shirt", price: 500, size: "M", quantity: 2 });
        expect(order.paymentMethod).toBe("COD");
        expect((await userModel.findById(user.userId)).cartData).toEqual({});
    });

    it("rejects a size the product does not come in", async () => {
        const res = await post("place", { items: [cartItem(product, "XL", 1)], address });
        expect(res.body).toEqual({ success: false, message: "Size XL is not available for Cotton Shirt" });
        expect(await orderModel.countDocuments()).toBe(0);
    });

    it("rejects a product that no longer exists", async () => {
        const gone = await createProduct();
        await gone.deleteOne();
        const res = await post("place", { items: [cartItem(gone, "M", 1)], address });
        expect(res.body).toEqual({ success: false, message: "A product in your cart is no longer available" });
    });

    it("rejects an empty cart", async () => {
        const res = await post("place", { items: [], address });
        expect(res.body).toEqual({ success: false, message: "items: Your cart is empty" });
    });

    it("rejects an incomplete address", async () => {
        const res = await post("place", { items: [cartItem(product, "M", 1)], address: { ...address, city: "  " } });
        expect(res.body).toEqual({ success: false, message: "address.city: Required" });
    });

    it("requires a login", async () => {
        const res = await api().post("/api/order/place").send(orderBody());
        expect(res.body).toMatchObject({ success: false, authFailed: true });
    });
});

describe("Stripe", () => {
    const placeStripeOrder = async () => {
        stripe.checkout.sessions.create.mockResolvedValue({ id: "cs_test_1", url: "https://checkout.stripe.com/pay/cs_test_1" });
        const res = await post("stripe", orderBody());
        return { res, order: await orderModel.findOne({ userId: user.userId }) };
    };

    it("creates a checkout session priced from the database", async () => {
        const { res, order } = await placeStripeOrder();

        expect(res.body).toEqual({ success: true, session_url: "https://checkout.stripe.com/pay/cs_test_1" });
        expect(order).toMatchObject({ amount: REAL_TOTAL, payment: false, stripeSessionId: "cs_test_1" });

        const session = stripe.checkout.sessions.create.mock.calls[0][0];
        expect(session.line_items.map((item) => [item.price_data.unit_amount, item.quantity])).toEqual([
            [50000, 2],
            [1000, 1],
        ]);
        expect(session.metadata).toEqual({ orderId: String(order._id) });
    });

    it("removes the order if Stripe fails to create the session", async () => {
        stripe.checkout.sessions.create.mockRejectedValue(new Error("Stripe is down"));
        const res = await post("stripe", orderBody());
        expect(res.body).toEqual({ success: false, message: "Stripe is down" });
        expect(await orderModel.countDocuments()).toBe(0);
    });

    it("marks the order paid when Stripe says it was paid", async () => {
        const { order } = await placeStripeOrder();
        stripe.checkout.sessions.retrieve.mockResolvedValue({ id: "cs_test_1", payment_status: "paid", status: "complete" });

        const res = await post("verifyStripe", { orderId: String(order._id), success: "true" });

        expect(res.body).toEqual({ success: true });
        expect(stripe.checkout.sessions.retrieve).toHaveBeenCalledWith("cs_test_1");
        expect((await orderModel.findById(order._id)).payment).toBe(true);
    });

    it("ignores success=true from the browser when Stripe says unpaid", async () => {
        const { order } = await placeStripeOrder();
        stripe.checkout.sessions.retrieve.mockResolvedValue({ id: "cs_test_1", payment_status: "unpaid", status: "open" });

        const res = await post("verifyStripe", { orderId: String(order._id), success: "true" });

        expect(res.body).toEqual({ success: false, message: "Payment was not completed" });
        expect(stripe.checkout.sessions.expire).toHaveBeenCalledWith("cs_test_1");
        expect(await orderModel.findById(order._id)).toBeNull();
    });

    it("does not let a user verify someone else's order", async () => {
        const { order } = await placeStripeOrder();
        const other = await registerUser();

        const res = await post("verifyStripe", { orderId: String(order._id) }, other.token);

        expect(res.body).toEqual({ success: false, message: "Order not found" });
        expect(stripe.checkout.sessions.retrieve).not.toHaveBeenCalled();
        expect(await orderModel.findById(order._id)).not.toBeNull();
    });
});

describe("Razorpay", () => {
    const placeRazorpayOrder = async () => {
        razorpay.orders.create.mockResolvedValue({ id: "order_rp_1", amount: REAL_TOTAL * 100, currency: "INR" });
        const res = await post("razorpay", orderBody());
        return { res, order: await orderModel.findOne({ userId: user.userId }) };
    };

    const sign = (razorpayOrderId, paymentId) =>
        crypto
            .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
            .update(`${razorpayOrderId}|${paymentId}`)
            .digest("hex");

    it("creates a Razorpay order for the database total, in paise", async () => {
        const { res, order } = await placeRazorpayOrder();

        expect(res.body).toMatchObject({ success: true, keyId: process.env.RAZORPAY_KEY_ID, orderId: String(order._id) });
        expect(razorpay.orders.create).toHaveBeenCalledWith({
            amount: REAL_TOTAL * 100,
            currency: "INR",
            receipt: String(order._id),
        });
        expect(order).toMatchObject({ razorpayOrderId: "order_rp_1", payment: false });
    });

    it("accepts a valid payment signature", async () => {
        const { order } = await placeRazorpayOrder();

        const res = await post("verifyRazorpay", {
            orderId: String(order._id),
            razorpay_order_id: "order_rp_1",
            razorpay_payment_id: "pay_1",
            razorpay_signature: sign("order_rp_1", "pay_1"),
        });

        expect(res.body).toEqual({ success: true });
        expect((await orderModel.findById(order._id)).payment).toBe(true);
    });

    it("rejects a forged signature", async () => {
        const { order } = await placeRazorpayOrder();

        const res = await post("verifyRazorpay", {
            orderId: String(order._id),
            razorpay_order_id: "order_rp_1",
            razorpay_payment_id: "pay_1",
            razorpay_signature: sign("order_rp_OTHER", "pay_1"),
        });

        expect(res.body).toEqual({ success: false, message: "Payment verification failed" });
        expect((await orderModel.findById(order._id)).payment).toBe(false);
    });

    it("removes the order when the window is closed without paying", async () => {
        const { order } = await placeRazorpayOrder();
        razorpay.orders.fetch.mockResolvedValue({ id: "order_rp_1", status: "created" });

        const res = await post("verifyRazorpay", { orderId: String(order._id) });

        expect(res.body).toEqual({ success: false, message: "Payment cancelled" });
        expect(await orderModel.findById(order._id)).toBeNull();
    });

    it("keeps the order if Razorpay says it was paid before the window closed", async () => {
        const { order } = await placeRazorpayOrder();
        razorpay.orders.fetch.mockResolvedValue({ id: "order_rp_1", status: "paid" });

        const res = await post("verifyRazorpay", { orderId: String(order._id) });

        expect(res.body).toEqual({ success: true });
        expect((await orderModel.findById(order._id)).payment).toBe(true);
    });
});

describe("order lists and status", () => {
    it("shows customers only their own orders, newest first", async () => {
        const other = await registerUser();
        await post("place", orderBody());
        await post("place", { items: [cartItem(product, "S", 1)], address });
        await post("place", orderBody(), other.token);

        const res = await post("userorders", {});

        expect(res.body.orders).toHaveLength(2);
        expect(res.body.orders.every((order) => order.userId === user.userId)).toBe(true);
        expect(res.body.orders[0].date).toBeGreaterThanOrEqual(res.body.orders[1].date);
    });

    it("lets the admin see all orders and update a status", async () => {
        await post("place", orderBody());
        const [order] = (await post("list", {}, adminToken())).body.orders;

        const res = await post("status", { orderId: order._id, status: "Shipped" }, adminToken());

        expect(res.body.success).toBe(true);
        expect((await orderModel.findById(order._id)).status).toBe("Shipped");
    });

    it("rejects a status that is not in the list", async () => {
        await post("place", orderBody());
        const order = await orderModel.findOne();

        const res = await post("status", { orderId: String(order._id), status: "Teleported" }, adminToken());

        expect(res.body).toEqual({ success: false, message: "status: Invalid status" });
        expect((await orderModel.findById(order._id)).status).toBe("Order Placed");
    });

    it("does not let customers change a status", async () => {
        await post("place", orderBody());
        const order = await orderModel.findOne();
        const res = await post("status", { orderId: String(order._id), status: "Delivered" });
        expect(res.body).toMatchObject({ success: false, authFailed: true });
    });
});
