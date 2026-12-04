import { describe, it, expect, beforeEach, vi } from "vitest";
import orderModel from "../models/orderModel.js";
import couponModel from "../models/couponModel.js";
import { api, registerUser, adminToken, createProduct, address, cartItem } from "./helpers.js";
import { couponDiscount, couponProblem } from "../utils/coupons.js";
import { expireUnpaidOrders } from "../services/orderService.js";
import { UNPAID_ORDER_LIFETIME } from "../utils/orderStatus.js";

const stripe = vi.hoisted(() => ({
    checkout: { sessions: { create: vi.fn(), retrieve: vi.fn(), expire: vi.fn() } },
    coupons: { create: vi.fn() },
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

const order = (path, body, token = user.token) => api().post(`/api/order/${path}`).set("token", token).send(body);
const coupon = (path, body, token) => api().post(`/api/coupon/${path}`).set("token", token).send(body);
const admin = (path, body) => coupon(path, body, adminToken());

// 2 x M at 500 = 1000 of items
const items = () => [cartItem(product, "M", 2)];
const makeCoupon = (overrides = {}) => couponModel.create({ code: "SAVE10", type: "percent", value: 10, ...overrides });

beforeEach(async () => {
    vi.clearAllMocks();
    user = await registerUser();
    product = await createProduct({ price: 500 });
});

describe("working out the discount", () => {
    it("takes a percentage, capped at the maximum", () => {
        expect(couponDiscount({ type: "percent", value: 10 }, 1000)).toBe(100);
        expect(couponDiscount({ type: "percent", value: 10, maxDiscount: 50 }, 1000)).toBe(50);
        expect(couponDiscount({ type: "percent", value: 15 }, 333)).toBe(49.95);
    });

    it("takes a flat amount, never more than the items cost", () => {
        expect(couponDiscount({ type: "flat", value: 200 }, 1000)).toBe(200);
        expect(couponDiscount({ type: "flat", value: 200 }, 150)).toBe(150);
    });

    it("explains why a code can't be used", () => {
        const now = new Date("2026-06-01");
        expect(couponProblem(null, 100, now)).toBe("This code isn't valid");
        expect(couponProblem({ active: false }, 100, now)).toBe("This code isn't valid");
        expect(couponProblem({ active: true, expiresAt: new Date("2026-05-31") }, 100, now)).toBe("This code has expired");
        expect(couponProblem({ active: true, usageLimit: 5, usedCount: 5 }, 100, now)).toBe("This code has been fully used");
        expect(couponProblem({ active: true, minOrder: 999 }, 499, now)).toBe("This code needs an order of ₹999 or more. Add ₹500 more to use it.");
        expect(couponProblem({ active: true, minOrder: 499, expiresAt: new Date("2026-06-02") }, 499, now)).toBeNull();
    });
});

describe("applying a code in the cart", () => {
    it("prices the cart with the code, in any case", async () => {
        await makeCoupon({ description: "10% off" });
        const res = await coupon("apply", { code: " save10 ", items: items() }, user.token);
        expect(res.body).toMatchObject({
            success: true, message: "Code SAVE10 applied",
            coupon: { code: "SAVE10", description: "10% off", type: "percent", value: 10 },
            subtotal: 1000, discount: 100, delivery: 10, total: 910,
        });
    });

    it("says why a code doesn't work", async () => {
        await makeCoupon({ minOrder: 1500 });
        expect((await coupon("apply", { code: "NOPE", items: items() }, user.token)).body).toEqual({ success: false, message: "This code isn't valid" });
        expect((await coupon("apply", { code: "SAVE10", items: items() }, user.token)).body.message).toMatch(/Add ₹500 more/);
    });

    it("needs a login", async () => {
        await makeCoupon();
        const res = await api().post("/api/coupon/apply").send({ code: "SAVE10", items: items() });
        expect(res.body.authFailed).toBe(true);
    });
});

describe("ordering with a code", () => {
    it("takes the discount off a cash on delivery order and counts the use", async () => {
        await makeCoupon();
        const res = await order("place", { items: items(), address, couponCode: "save10" });
        expect(res.body.success).toBe(true);

        const placed = await orderModel.findOne({ userId: user.userId });
        expect(placed).toMatchObject({ subtotal: 1000, discount: 100, couponCode: "SAVE10", amount: 910 });
        expect((await couponModel.findOne()).usedCount).toBe(1);
    });

    it("lets each customer use a code once by default", async () => {
        await makeCoupon();
        await order("place", { items: items(), address, couponCode: "SAVE10" });
        const again = await order("place", { items: items(), address, couponCode: "SAVE10" });
        expect(again.body).toEqual({ success: false, message: "You've already used this code" });

        // Another customer still can
        const other = await registerUser();
        expect((await order("place", { items: items(), address, couponCode: "SAVE10" }, other.token)).body.success).toBe(true);
    });

    it("gives the use back when the order is cancelled", async () => {
        await makeCoupon();
        await order("place", { items: items(), address, couponCode: "SAVE10" });
        const placed = await orderModel.findOne({ userId: user.userId });
        await order("cancel", { orderId: String(placed._id) });

        expect((await couponModel.findOne()).usedCount).toBe(0);
        expect((await order("place", { items: items(), address, couponCode: "SAVE10" })).body.success).toBe(true);
    });

    it("stops at the total number of uses, even when orders arrive together", async () => {
        await makeCoupon({ usageLimit: 3, perUserLimit: 0 });
        product = await createProduct({ price: 500, sizes: [{ size: "M", stock: 100 }] });
        const customers = await Promise.all(Array.from({ length: 8 }, () => registerUser()));

        const results = await Promise.all(customers.map((customer) =>
            order("place", { items: [cartItem(product, "M", 1)], address, couponCode: "SAVE10" }, customer.token)));

        expect(results.filter((res) => res.body.success)).toHaveLength(3);
        expect((await couponModel.findOne()).usedCount).toBe(3);
        expect(await orderModel.countDocuments({ couponCode: "SAVE10" })).toBe(3);
        // The orders that missed out didn't keep any stock
        expect((await product.constructor.findById(product._id)).sizes[0].stock).toBe(97);
    });

    it("refuses an expired or switched-off code at checkout", async () => {
        await makeCoupon({ expiresAt: new Date(Date.now() - 1000) });
        expect((await order("place", { items: items(), address, couponCode: "SAVE10" })).body.message).toBe("This code has expired");
        expect(await orderModel.countDocuments()).toBe(0);
    });

    it("sends Stripe the discount as a one-off coupon", async () => {
        await makeCoupon({ type: "flat", value: 150 });
        stripe.coupons.create.mockResolvedValue({ id: "co_1" });
        stripe.checkout.sessions.create.mockResolvedValue({ id: "cs_1", url: "https://stripe.test/cs_1" });

        const res = await order("stripe", { items: items(), address, couponCode: "SAVE10" });

        expect(res.body.success).toBe(true);
        expect(stripe.coupons.create).toHaveBeenCalledWith(expect.objectContaining({ amount_off: 15000, currency: "inr", max_redemptions: 1 }));
        expect(stripe.checkout.sessions.create.mock.calls[0][0].discounts).toEqual([{ coupon: "co_1" }]);
        expect((await orderModel.findOne()).amount).toBe(860);
    });

    it("charges Razorpay the discounted total", async () => {
        await makeCoupon();
        razorpay.orders.create.mockResolvedValue({ id: "order_1", amount: 91000, currency: "INR" });
        await order("razorpay", { items: items(), address, couponCode: "SAVE10" });
        expect(razorpay.orders.create).toHaveBeenCalledWith(expect.objectContaining({ amount: 91000 }));
    });

    it("gives the use back when an unpaid online order is removed", async () => {
        await makeCoupon();
        razorpay.orders.create.mockResolvedValue({ id: "order_1", amount: 91000, currency: "INR" });
        razorpay.orders.fetch.mockResolvedValue({ id: "order_1", status: "created", amount_paid: 0 });
        await order("razorpay", { items: items(), address, couponCode: "SAVE10" });
        expect((await couponModel.findOne()).usedCount).toBe(1);

        await expireUnpaidOrders({ now: Date.now() + UNPAID_ORDER_LIFETIME + 1000 });
        expect(await orderModel.countDocuments()).toBe(0);
        expect((await couponModel.findOne()).usedCount).toBe(0);
    });

    it("gives the use back when the payment service refuses the order", async () => {
        await makeCoupon();
        stripe.coupons.create.mockRejectedValue(new Error("Stripe is down"));
        const res = await order("stripe", { items: items(), address, couponCode: "SAVE10" });
        expect(res.body.success).toBe(false);
        expect((await couponModel.findOne()).usedCount).toBe(0);
    });
});

describe("offers in the cart", () => {
    it("lists public codes that can still be used", async () => {
        await makeCoupon({ code: "WELCOME", public: true, minOrder: 0, description: "10% off" });
        await makeCoupon({ code: "BIG", public: true, minOrder: 2000 });
        await makeCoupon({ code: "SECRET" });
        await makeCoupon({ code: "OFF", public: true, active: false });
        await makeCoupon({ code: "OLD", public: true, expiresAt: new Date(Date.now() - 1000) });
        await makeCoupon({ code: "GONE", public: true, usageLimit: 1, usedCount: 1 });

        const res = await api().get("/api/coupon/offers");
        expect(res.body.offers.map((offer) => offer.code)).toEqual(["WELCOME", "BIG"]);
        expect(res.body.offers[0].usedCount).toBeUndefined();
    });
});

describe("admin", () => {
    it("creates, lists, switches off and deletes codes", async () => {
        const created = await admin("add", { code: "diwali25", type: "percent", value: 25, maxDiscount: 500, expiresAt: "2027-01-01T00:00:00.000Z", public: true });
        expect(created.body).toMatchObject({ success: true, message: "Code DIWALI25 created" });

        expect((await admin("add", { code: "DIWALI25", type: "flat", value: 1 })).body.message).toBe("There is already a code DIWALI25");
        expect((await admin("add", { code: "BAD CODE", type: "flat", value: 1 })).body.success).toBe(false);
        expect((await admin("add", { code: "TOOMUCH", type: "percent", value: 120 })).body.message).toBe("value: A percentage can't be more than 100");

        const listed = await admin("list", {});
        expect(listed.body.coupons).toHaveLength(1);
        const id = listed.body.coupons[0]._id;

        expect((await admin("update", { id, active: false })).body.message).toBe("Code DIWALI25 turned off");
        expect((await coupon("apply", { code: "DIWALI25", items: items() }, user.token)).body.message).toBe("This code isn't valid");

        expect((await admin("remove", { id })).body.message).toBe("Code DIWALI25 deleted");
        expect(await couponModel.countDocuments()).toBe(0);
    });

    it("is admin only", async () => {
        expect((await coupon("list", {}, user.token)).body.success).toBe(false);
        expect((await coupon("add", { code: "X1X", type: "flat", value: 1 }, user.token)).body.success).toBe(false);
    });
});
