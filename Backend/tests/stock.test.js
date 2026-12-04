import { describe, it, expect, beforeEach, vi } from "vitest";
import productModel from "../models/productModel.js";
import orderModel from "../models/orderModel.js";
import { reserveStock } from "../utils/stock.js";
import { api, registerUser, createProduct, address, cartItem } from "./helpers.js";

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
let shirt;
let jeans;

const post = (path, body, token = user.token) => api().post(path).set("token", token).send(body);
const placeOrder = (items, path = "/api/order/place", token) => post(path, { items, address }, token);

const stockOf = async (product, size) =>
    (await productModel.findById(product._id)).sizes.find((entry) => entry.size === size).stock;

beforeEach(async () => {
    vi.clearAllMocks();
    user = await registerUser();
    shirt = await createProduct({ name: "Shirt", sizes: [{ size: "M", stock: 3 }, { size: "L", stock: 0 }] });
    jeans = await createProduct({ name: "Jeans", sizes: [{ size: "32", stock: 1 }] });
});

describe("placing an order", () => {
    it("takes the items out of stock", async () => {
        const res = await placeOrder([cartItem(shirt, "M", 2), cartItem(jeans, "32", 1)]);

        expect(res.body.success).toBe(true);
        expect(await stockOf(shirt, "M")).toBe(1);
        expect(await stockOf(jeans, "32")).toBe(0);
    });

    it("refuses more than is in stock", async () => {
        const res = await placeOrder([cartItem(shirt, "M", 4)]);

        expect(res.body).toEqual({ success: false, message: "Only 3 left of Shirt in size M" });
        expect(await stockOf(shirt, "M")).toBe(3);
        expect(await orderModel.countDocuments()).toBe(0);
    });

    it("refuses a sold-out size", async () => {
        const res = await placeOrder([cartItem(shirt, "L", 1)]);
        expect(res.body).toEqual({ success: false, message: "Shirt in size L is sold out" });
    });

    it("counts the same size listed twice together", async () => {
        const res = await placeOrder([cartItem(shirt, "M", 2), cartItem(shirt, "M", 2)]);
        expect(res.body).toEqual({ success: false, message: "Only 3 left of Shirt in size M" });
    });

    it("does not store stock counts in the order", async () => {
        await placeOrder([cartItem(shirt, "M", 1)]);
        const order = await orderModel.findOne().lean();
        expect(order.items[0].sizes).toBeUndefined();
        expect(order.items[0]).toMatchObject({ name: "Shirt", size: "M", quantity: 1 });
    });

    it("sells the last item to only one of two customers ordering at once", async () => {
        const other = await registerUser();

        const results = await Promise.all([
            placeOrder([cartItem(jeans, "32", 1)]),
            placeOrder([cartItem(jeans, "32", 1)], "/api/order/place", other.token),
        ]);

        expect(results.map((res) => res.body.success).sort()).toEqual([false, true]);
        expect(await orderModel.countDocuments()).toBe(1);
        expect(await stockOf(jeans, "32")).toBe(0);
    });

    it("never oversells under many simultaneous orders", async () => {
        const buyers = await Promise.all(Array.from({ length: 6 }, () => registerUser()));

        const results = await Promise.all(buyers.map((buyer) => placeOrder([cartItem(shirt, "M", 1)], "/api/order/place", buyer.token)));

        expect(results.filter((res) => res.body.success)).toHaveLength(3);
        expect(await stockOf(shirt, "M")).toBe(0);
    });
});

describe("reserveStock", () => {
    it("puts back lines it already took when a later line runs out", async () => {
        // The pricing check passed, then someone else bought the jeans
        const items = [
            { _id: shirt._id, name: "Shirt", size: "M", quantity: 2 },
            { _id: jeans._id, name: "Jeans", size: "32", quantity: 1 },
        ];
        await productModel.updateOne({ _id: jeans._id }, { $set: { "sizes.0.stock": 0 } });

        await expect(reserveStock(items)).rejects.toThrow("Not enough stock left for Jeans in size 32");
        expect(await stockOf(shirt, "M")).toBe(3);
    });
});

describe("online payments that don't complete give the stock back", () => {
    const placeStripe = async () => {
        stripe.checkout.sessions.create.mockResolvedValue({ id: "cs_1", url: "https://checkout.stripe.com/cs_1" });
        await placeOrder([cartItem(shirt, "M", 2)], "/api/order/stripe");
        return orderModel.findOne();
    };

    const placeRazorpay = async () => {
        razorpay.orders.create.mockResolvedValue({ id: "order_rp_1", amount: 101000, currency: "INR" });
        await placeOrder([cartItem(shirt, "M", 2)], "/api/order/razorpay");
        return orderModel.findOne();
    };

    it("holds the stock while the customer is paying", async () => {
        await placeStripe();
        expect(await stockOf(shirt, "M")).toBe(1);
    });

    it("when Stripe can't create the session", async () => {
        stripe.checkout.sessions.create.mockRejectedValue(new Error("Stripe is down"));
        await placeOrder([cartItem(shirt, "M", 2)], "/api/order/stripe");
        expect(await stockOf(shirt, "M")).toBe(3);
    });

    it("when the Stripe payment wasn't completed, only once even if verified twice", async () => {
        const order = await placeStripe();
        stripe.checkout.sessions.retrieve.mockResolvedValue({ id: "cs_1", payment_status: "unpaid", status: "open" });

        await Promise.all([
            post("/api/order/verifyStripe", { orderId: String(order._id) }),
            post("/api/order/verifyStripe", { orderId: String(order._id) }),
        ]);

        expect(await stockOf(shirt, "M")).toBe(3);
        expect(await orderModel.countDocuments()).toBe(0);
    });

    it("but not when the Stripe payment went through", async () => {
        const order = await placeStripe();
        stripe.checkout.sessions.retrieve.mockResolvedValue({ id: "cs_1", payment_status: "paid", status: "complete" });

        await post("/api/order/verifyStripe", { orderId: String(order._id) });

        expect(await stockOf(shirt, "M")).toBe(1);
    });

    it("when Razorpay can't create its order", async () => {
        razorpay.orders.create.mockRejectedValue({ error: { description: "Bad key" } });
        const res = await placeOrder([cartItem(shirt, "M", 2)], "/api/order/razorpay");
        expect(res.body).toEqual({ success: false, message: "Bad key" });
        expect(await stockOf(shirt, "M")).toBe(3);
    });

    it("when the Razorpay window is closed without paying", async () => {
        const order = await placeRazorpay();
        razorpay.orders.fetch.mockResolvedValue({ id: "order_rp_1", status: "created" });

        await post("/api/order/verifyRazorpay", { orderId: String(order._id) });

        expect(await stockOf(shirt, "M")).toBe(3);
    });

    it("into a product edited since, as long as the size still exists", async () => {
        const order = await placeRazorpay();
        await productModel.updateOne({ _id: shirt._id }, { $set: { sizes: [{ size: "M", stock: 10 }] } });
        razorpay.orders.fetch.mockResolvedValue({ id: "order_rp_1", status: "created" });

        await post("/api/order/verifyRazorpay", { orderId: String(order._id) });

        expect(await stockOf(shirt, "M")).toBe(12);
    });
});

describe("cart", () => {
    const cart = (path, body) => post(`/api/cart/${path}`, body);

    it("won't add more than is in stock", async () => {
        await cart("add", { itemId: String(jeans._id), size: "32" });
        const res = await cart("add", { itemId: String(jeans._id), size: "32" });

        expect(res.body).toEqual({ success: false, message: "Only 1 left of Jeans in size 32" });
        expect((await cart("get", {})).body.cartData).toEqual({ [jeans._id]: { 32: 1 } });
    });

    it("won't add a sold-out size or one the product doesn't have", async () => {
        expect((await cart("add", { itemId: String(shirt._id), size: "L" })).body.message).toBe("Shirt in size L is sold out");
        expect((await cart("add", { itemId: String(shirt._id), size: "XS" })).body.message).toBe("Size XS is not available for Shirt");
    });

    it("won't set a quantity above the stock", async () => {
        const res = await cart("update", { itemId: String(shirt._id), size: "M", quantity: 4 });
        expect(res.body).toEqual({ success: false, message: "Only 3 left of Shirt in size M" });
    });

    it("always lets an item be removed, even a deleted product", async () => {
        await cart("add", { itemId: String(jeans._id), size: "32" });
        await jeans.deleteOne();

        const res = await cart("update", { itemId: String(jeans._id), size: "32", quantity: 0 });

        expect(res.body.success).toBe(true);
    });
});
