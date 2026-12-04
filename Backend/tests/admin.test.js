import { describe, it, expect, beforeEach } from "vitest";
import orderModel from "../models/orderModel.js";
import productModel from "../models/productModel.js";
import reviewModel from "../models/reviewModel.js";
import couponModel from "../models/couponModel.js";
import { api, registerUser, adminToken, createProduct, address } from "./helpers.js";
import { dashboardStats } from "../controllers/adminController.js";
import { refreshProductRating } from "../controllers/reviewController.js";
import { dayKey, startOfDay, lastDays, addDays } from "../utils/storeTime.js";

const admin = (path, body = {}, token = adminToken()) => api().post(path).set("token", token).send(body);

let shirt;
let jeans;

// An order straight in the database, as if placed earlier
const makeOrder = (overrides = {}) => {
    const { product = shirt, quantity = 1, ...rest } = overrides;
    return orderModel.create({
        userId: "customer-1",
        items: [{ _id: product._id, name: product.name, image: product.image, price: product.price, size: "M", quantity }],
        amount: product.price * quantity + 10,
        address,
        paymentMethod: "COD",
        payment: false,
        status: "Order Placed",
        date: Date.now(),
        ...rest,
    });
};

beforeEach(async () => {
    shirt = await createProduct({ name: "Cotton Shirt", price: 500 });
    jeans = await createProduct({ name: "Blue Jeans", price: 600, sizes: [{ size: "M", stock: 20 }, { size: "L", stock: 20 }] });
});

describe("store days", () => {
    it("groups moments by the store's calendar day (India)", () => {
        // 00:30 on 4 December in India is still 3 December in UTC
        expect(dayKey(Date.parse("2026-12-03T19:00:00Z"))).toBe("2026-12-04");
        expect(dayKey(Date.parse("2026-12-03T18:00:00Z"))).toBe("2026-12-03");
        expect(new Date(startOfDay("2026-12-04")).toISOString()).toBe("2026-12-03T18:30:00.000Z");
    });

    it("works in zones with daylight saving", () => {
        // London moves to summer time on 29 March 2026
        expect(new Date(startOfDay("2026-03-29", "Europe/London")).toISOString()).toBe("2026-03-29T00:00:00.000Z");
        expect(new Date(startOfDay("2026-03-30", "Europe/London")).toISOString()).toBe("2026-03-29T23:00:00.000Z");
    });

    it("lists the last days, oldest first", () => {
        expect(lastDays(3, Date.parse("2026-03-01T06:00:00Z"))).toEqual(["2026-02-27", "2026-02-28", "2026-03-01"]);
        expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    });
});

describe("dashboard numbers", () => {
    // Midday on 4 December 2026 in India
    const NOW = Date.parse("2026-12-04T06:30:00Z");

    it("adds up sales by day and compares them with the days before", async () => {
        await productModel.updateOne({ _id: shirt._id }, { sizes: [{ size: "S", stock: 0 }, { size: "M", stock: 3 }, { size: "L", stock: 20 }] });

        await makeOrder({ quantity: 2, date: NOW - 3600_000, address: { ...address, firstName: "Asha", lastName: "Verma" } });
        // Just after midnight in India on the 4th
        await makeOrder({
            product: jeans, paymentMethod: "Stripe", payment: true, status: "Delivered", date: Date.parse("2026-12-03T19:00:00Z"),
            subtotal: 600, couponCode: "SAVE10", discount: 60, amount: 550,
        });
        // Not sales: unpaid online, cancelled, returned
        await makeOrder({ paymentMethod: "Stripe", payment: false, date: NOW - 7200_000, amount: 999 });
        await makeOrder({ status: "Cancelled", date: NOW - 3 * 3600_000 });
        await makeOrder({ paymentMethod: "Razorpay", payment: true, status: "Returned", date: NOW - 4 * 3600_000 });
        // The previous 7 days end at 23:30 on 27 November in India; the current ones start at 00:15 on the 28th
        await makeOrder({ status: "Delivered", payment: true, date: Date.parse("2026-11-27T18:00:00Z"), amount: 300 });
        await makeOrder({ date: Date.parse("2026-11-27T18:45:00Z"), amount: 200 });
        // Too old to count at all
        await makeOrder({ date: Date.parse("2026-10-01T06:00:00Z"), amount: 5000 });

        const stats = await dashboardStats(7, NOW);

        expect(stats).toMatchObject({ days: 7, from: "2026-11-28", to: "2026-12-04", timezone: "Asia/Kolkata" });
        expect(stats.totals).toEqual({ sales: 1760, orders: 3, items: 4, average: 586.67 });
        expect(stats.previous).toEqual({ sales: 300, orders: 1, items: 1, average: 300 });

        expect(stats.daily).toHaveLength(7);
        expect(stats.daily[0]).toEqual({ date: "2026-11-28", sales: 200, orders: 1 });
        expect(stats.daily[6]).toEqual({ date: "2026-12-04", sales: 1560, orders: 2 });
        expect(stats.daily.slice(1, 6).every((day) => day.sales === 0 && day.orders === 0)).toBe(true);

        expect(stats.statuses).toEqual([
            { status: "Order Placed", count: 2 },
            { status: "Awaiting payment", count: 1 },
            { status: "Delivered", count: 1 },
            { status: "Cancelled", count: 1 },
            { status: "Returned", count: 1 },
        ]);
        expect(stats.methods).toEqual([
            { method: "COD", orders: 2, sales: 1210 },
            { method: "Stripe", orders: 1, sales: 550 },
        ]);
        expect(stats.topProducts.map(({ name, units, sales }) => ({ name, units, sales }))).toEqual([
            { name: "Cotton Shirt", units: 3, sales: 1500 },
            { name: "Blue Jeans", units: 1, sales: 600 },
        ]);
        expect(stats.topProducts[0].productId).toBe(String(shirt._id));
        expect(stats.coupons).toEqual({ orders: 1, discount: 60, codes: [{ code: "SAVE10", orders: 1, discount: 60 }] });

        expect(stats.stock.low).toBe(1);
        expect(stats.stock.soldOut).toBe(1);
        expect(stats.stock.products).toEqual([
            { _id: shirt._id, name: "Cotton Shirt", image: shirt.image[0], sizes: [{ size: "S", stock: 0 }, { size: "M", stock: 3 }] },
        ]);

        expect(stats.recentOrders[0]).toMatchObject({ customer: "Asha Verma", status: "Order Placed", items: 2, amount: 1010 });
        expect(stats.recentOrders[1]).toMatchObject({ status: "Awaiting payment", amount: 999 });
        expect(stats.recentOrders).toHaveLength(6);
    });

    it("counts new customers, reviews and what's waiting", async () => {
        await registerUser();
        await registerUser();
        await reviewModel.create([
            { productId: shirt._id, userId: "a", name: "Asha V.", rating: 5, comment: "Lovely fabric, fits well." },
            { productId: shirt._id, userId: "b", name: "Ravi K.", rating: 2, comment: "Thin fabric, not great." },
        ]);
        await makeOrder({ status: "Return requested", payment: true, returnRequest: { status: "requested", reason: "Too small", requestedAt: new Date() } });
        await makeOrder({ status: "Cancelled", paymentMethod: "Stripe", payment: true, refund: { method: "stripe", status: "failed", amount: 510 } });
        await makeOrder({ status: "Packing" });
        await makeOrder({ paymentMethod: "Stripe", payment: false });

        const res = await admin("/api/admin/stats", { days: 30 });

        expect(res.body.success).toBe(true);
        expect(res.body.stats.days).toBe(30);
        expect(res.body.stats.daily).toHaveLength(30);
        expect(res.body.stats.customers).toEqual({ new: 2, previous: 0 });
        expect(res.body.stats.reviews).toEqual({ count: 2, average: 3.5, low: 1 });
        expect(res.body.stats.attention).toEqual({ returns: 1, refunds: 1, toShip: 1 });

        expect((await admin("/api/admin/attention")).body).toEqual({ success: true, returns: 1, refunds: 1, toShip: 1 });
    });

    it("works with no orders at all", async () => {
        const stats = await dashboardStats(90, NOW);
        expect(stats.totals).toEqual({ sales: 0, orders: 0, items: 0, average: 0 });
        expect(stats.daily).toHaveLength(90);
        expect(stats.statuses).toEqual([]);
        expect(stats.topProducts).toEqual([]);
        expect(stats.coupons).toEqual({ orders: 0, discount: 0, codes: [] });
        expect(stats.stock).toEqual({ low: 0, soldOut: 0, products: [] });
    });

    it("only takes 7, 30 or 90 days, and only from the admin", async () => {
        expect((await admin("/api/admin/stats", { days: 14 })).body).toEqual({ success: false, message: "days: Choose 7, 30 or 90 days" });
        expect((await admin("/api/admin/stats", {})).body.stats.days).toBe(30);

        const customer = await registerUser();
        expect((await admin("/api/admin/stats", {}, customer.token)).body.success).toBe(false);
        expect((await admin("/api/admin/attention", {}, customer.token)).body.success).toBe(false);
    });
});

describe("the admin's order lists", () => {
    const list = (body) => admin("/api/order/list", body);

    it("shows one view at a time, with counts for each", async () => {
        await makeOrder();
        await makeOrder({ status: "Packing", paymentMethod: "Razorpay", payment: true });
        await makeOrder({ status: "Shipped" });
        await makeOrder({ paymentMethod: "Stripe", payment: false });
        await makeOrder({ status: "Cancelled" });
        await makeOrder({ status: "Return requested", payment: true, returnRequest: { status: "requested", reason: "Too big", requestedAt: new Date() } });

        const res = await list({ view: "toship" });

        expect(res.body.success).toBe(true);
        expect(res.body.orders.map((order) => order.status).sort()).toEqual(["Order Placed", "Packing"]);
        expect(res.body).toMatchObject({ total: 2, page: 1, pages: 1 });
        expect(res.body.counts).toEqual({ all: 6, action: 1, toship: 2, active: 3, unpaid: 1, closed: 1 });

        expect((await list({ view: "unpaid" })).body.orders).toHaveLength(1);
        expect((await list({ view: "closed" })).body.orders[0].status).toBe("Cancelled");
    });

    it("pages through orders, newest first", async () => {
        for (let n = 0; n < 5; n++) await makeOrder({ date: Date.now() - n * 60_000, amount: 100 + n });

        const first = await list({ limit: 2 });
        const last = await list({ limit: 2, page: 3 });

        expect(first.body.orders.map((order) => order.amount)).toEqual([100, 101]);
        expect(first.body).toMatchObject({ total: 5, pages: 3 });
        expect(last.body.orders.map((order) => order.amount)).toEqual([104]);
        expect((await list({ limit: 101 })).body.success).toBe(false);
    });

    it("finds orders by number, customer, payment method and date", async () => {
        const asha = await makeOrder({ address: { ...address, firstName: "Asha", lastName: "Verma", email: "asha@test.com", phone: "9876543210" } });
        await makeOrder({ address: { ...address, firstName: "Ravi", lastName: "Kumar", email: "ravi@test.com", phone: "9123456780" }, paymentMethod: "Razorpay", payment: true });
        await makeOrder({ address: { ...address, firstName: "Old", lastName: "Order" }, date: Date.parse("2026-01-15T10:00:00Z") });

        const number = String(asha._id).slice(-8).toUpperCase();
        expect((await list({ q: `#${number}` })).body.orders.map((order) => order._id)).toEqual([String(asha._id)]);
        expect((await list({ q: "asha verma" })).body.total).toBe(1);
        expect((await list({ q: "91234" })).body.orders[0].address.firstName).toBe("Ravi");
        expect((await list({ q: "nobody" })).body.total).toBe(0);
        // Text that looks like a pattern is searched as text
        expect((await list({ q: ".*" })).body.total).toBe(0);

        expect((await list({ method: "Razorpay" })).body.total).toBe(1);
        expect((await list({ from: "2026-01-15", to: "2026-01-15" })).body.orders[0].address.firstName).toBe("Old");
        expect((await list({ from: "2026-01-16", to: "2026-01-20" })).body.total).toBe(0);

        // The counts follow the search too
        expect((await list({ q: "ravi" })).body.counts.all).toBe(1);
    });

    it("lists the returns queue oldest first and recent decisions newest first", async () => {
        const request = (daysAgo) => ({ status: "requested", reason: "Too small", requestedAt: new Date(Date.now() - daysAgo * 86400_000) });
        const newer = await makeOrder({ status: "Return requested", payment: true, returnRequest: request(1) });
        const older = await makeOrder({ status: "Return requested", payment: true, returnRequest: request(3) });
        await makeOrder({ status: "Returned", payment: true, returnRequest: { ...request(9), status: "approved", decidedAt: new Date(Date.now() - 5 * 86400_000) } });
        const latest = await makeOrder({ status: "Delivered", payment: true, returnRequest: { ...request(6), status: "rejected", decidedAt: new Date(Date.now() - 86400_000) } });

        expect((await list({ view: "returns" })).body.orders.map((order) => order._id)).toEqual([String(older._id), String(newer._id)]);
        const decided = (await list({ view: "decided" })).body.orders;
        expect(decided).toHaveLength(2);
        expect(decided[0]._id).toBe(String(latest._id));
    });

    it("rejects unknown lists and dates the wrong way round", async () => {
        expect((await list({ view: "everything" })).body).toEqual({ success: false, message: "view: Unknown list" });
        expect((await list({ from: "2026-02-01", to: "2026-01-01" })).body).toEqual({ success: false, message: "from: The start date is after the end date" });
        expect((await list({ from: "yesterday" })).body.success).toBe(false);
    });
});

describe("review moderation", () => {
    let reviews;
    const reviewList = (body) => admin("/api/review/admin/list", body);
    const publicList = () => api().get("/api/review/list").query({ productId: String(shirt._id) });

    beforeEach(async () => {
        reviews = await reviewModel.create([
            { productId: shirt._id, userId: "a", name: "Asha V.", rating: 5, comment: "Lovely fabric, fits well.", createdAt: new Date(Date.now() - 3000) },
            { productId: shirt._id, userId: "b", name: "Ravi K.", rating: 1, comment: "Rude words about the courier.", createdAt: new Date(Date.now() - 2000) },
            { productId: jeans._id, userId: "a", name: "Asha V.", rating: 4, title: "Good denim", comment: "Sturdy and comfortable.", createdAt: new Date(Date.now() - 1000) },
        ]);
        await refreshProductRating(String(shirt._id));
        await refreshProductRating(String(jeans._id));
    });

    it("lists every review, newest first, with its product and counts", async () => {
        const res = await reviewList({});

        expect(res.body.success).toBe(true);
        expect(res.body.reviews.map((review) => review.comment)).toEqual([
            "Sturdy and comfortable.", "Rude words about the courier.", "Lovely fabric, fits well.",
        ]);
        expect(res.body.reviews[0].product).toEqual({ _id: String(jeans._id), name: "Blue Jeans", image: jeans.image[0] });
        expect(res.body.counts).toEqual({ all: 3, visible: 3, hidden: 0, low: 1, unanswered: 3 });

        expect((await reviewList({ show: "low" })).body.reviews.map((review) => review.name)).toEqual(["Ravi K."]);
        expect((await reviewList({ rating: 4 })).body.total).toBe(1);
        expect((await reviewList({ q: "jeans" })).body.reviews[0].title).toBe("Good denim");
        expect((await reviewList({ q: "courier" })).body.total).toBe(1);
        expect((await reviewList({ show: "everything" })).body.success).toBe(false);
    });

    it("hides a review from shoppers and the rating, and shows it again", async () => {
        const id = String(reviews[1]._id);

        const res = await admin("/api/review/admin/hide", { id, hidden: true });

        expect(res.body).toMatchObject({ success: true, message: "Review hidden from shoppers" });
        expect(res.body.review.hidden).toBe(true);
        const shown = await publicList();
        expect(shown.body.reviews).toHaveLength(1);
        expect(shown.body.summary).toMatchObject({ count: 1, average: 5 });
        expect(await productModel.findById(shirt._id).lean()).toMatchObject({ ratingAvg: 5, ratingCount: 1 });
        expect((await reviewList({})).body.counts).toMatchObject({ visible: 2, hidden: 1, unanswered: 2 });

        await admin("/api/review/admin/hide", { id, hidden: false });
        expect((await publicList()).body.reviews).toHaveLength(2);
        expect(await productModel.findById(shirt._id).lean()).toMatchObject({ ratingAvg: 3, ratingCount: 2 });
    });

    it("tells the customer their review was hidden", async () => {
        const customer = await registerUser();
        await reviewModel.create({ productId: jeans._id, userId: customer.userId, name: "Test U.", rating: 2, comment: "Not what I expected.", hidden: true });

        const res = await api().post("/api/review/mine").set("token", customer.token).send({ productId: String(jeans._id) });

        expect(res.body.review).toMatchObject({ rating: 2, hidden: true });
    });

    it("posts a public reply from the store, and removes it", async () => {
        const id = String(reviews[1]._id);

        const res = await admin("/api/review/admin/reply", { id, text: "  Sorry about that. We've spoken to the courier.  " });

        expect(res.body).toMatchObject({ success: true, message: "Reply posted" });
        const shown = (await publicList()).body.reviews.find((review) => review._id === id);
        expect(shown.reply.text).toBe("Sorry about that. We've spoken to the courier.");
        expect(new Date(shown.reply.at).getTime()).toBeGreaterThan(Date.now() - 10_000);
        expect((await reviewList({ show: "unanswered" })).body.total).toBe(2);

        expect((await admin("/api/review/admin/reply", { id, text: "" })).body.message).toBe("Reply removed");
        expect((await publicList()).body.reviews.find((review) => review._id === id).reply).toBeUndefined();
    });

    it("deletes a review and works out the rating again", async () => {
        const res = await admin("/api/review/admin/remove", { id: String(reviews[1]._id) });

        expect(res.body).toEqual({ success: true, message: "Review deleted" });
        expect(await productModel.findById(shirt._id).lean()).toMatchObject({ ratingAvg: 5, ratingCount: 1 });
        expect((await admin("/api/review/admin/remove", { id: String(reviews[1]._id) })).body.message).toBe("Review not found");
    });

    it("shows reviews of removed products", async () => {
        await productModel.deleteOne({ _id: jeans._id });
        const res = await reviewList({});
        expect(res.body.reviews[0].product).toEqual({ _id: String(jeans._id), name: "Removed product" });
    });

    it("is only for the admin", async () => {
        const customer = await registerUser();
        for (const path of ["list", "hide", "reply", "remove"]) {
            const res = await admin(`/api/review/admin/${path}`, { id: String(reviews[0]._id), hidden: true, text: "x" }, customer.token);
            expect(res.body.success).toBe(false);
        }
        expect(await reviewModel.countDocuments({ hidden: true })).toBe(0);
    });
});

describe("editing coupons", () => {
    const edit = (body) => admin("/api/coupon/edit", body);

    it("changes the discount and rules but not the code", async () => {
        const coupon = await couponModel.create({ code: "SAVE10", description: "10% off", type: "percent", value: 10, maxDiscount: 100, expiresAt: new Date("2027-01-01"), usageLimit: 50 });

        const res = await edit({ id: String(coupon._id), code: "OTHER", type: "percent", value: 15, minOrder: 999, maxDiscount: null, expiresAt: null, usageLimit: 100, perUserLimit: 2, public: true });

        expect(res.body).toMatchObject({ success: true, message: "Code SAVE10 saved" });
        const saved = await couponModel.findById(coupon._id).lean();
        expect(saved).toMatchObject({ code: "SAVE10", value: 15, minOrder: 999, usageLimit: 100, perUserLimit: 2, public: true });
        expect(saved.maxDiscount).toBeUndefined();
        expect(saved.expiresAt).toBeUndefined();
        expect(saved.description).toBeUndefined();
    });

    it("drops the cap when a code becomes a flat amount", async () => {
        const coupon = await couponModel.create({ code: "SAVE10", type: "percent", value: 10, maxDiscount: 100 });
        await edit({ id: String(coupon._id), type: "flat", value: 150, maxDiscount: 80, description: "₹150 off" });
        expect(await couponModel.findById(coupon._id).lean()).toMatchObject({ type: "flat", value: 150, description: "₹150 off" });
        expect((await couponModel.findById(coupon._id).lean()).maxDiscount).toBeUndefined();
    });

    it("won't set the total uses below what's been used", async () => {
        const coupon = await couponModel.create({ code: "SAVE10", type: "percent", value: 10, usageLimit: 10, usedCount: 4 });
        const res = await edit({ id: String(coupon._id), type: "percent", value: 10, usageLimit: 3 });
        expect(res.body).toEqual({ success: false, message: "SAVE10 has been used 4 times, so the total uses can't be lower than that" });
        expect((await edit({ id: String(coupon._id), type: "percent", value: 120 })).body.message).toBe("value: A percentage can't be more than 100");
    });

    it("lists each code with the orders, discount and sales it brought", async () => {
        await couponModel.create([{ code: "SAVE10", type: "percent", value: 10 }, { code: "UNUSED", type: "flat", value: 50 }]);
        await makeOrder({ couponCode: "SAVE10", discount: 50, amount: 460 });
        await makeOrder({ couponCode: "SAVE10", discount: 60, amount: 550, paymentMethod: "Stripe", payment: true });
        // Neither counts
        await makeOrder({ couponCode: "SAVE10", discount: 50, status: "Cancelled" });
        await makeOrder({ couponCode: "SAVE10", discount: 50, paymentMethod: "Stripe", payment: false });

        const res = await admin("/api/coupon/list");

        const byCode = Object.fromEntries(res.body.coupons.map((coupon) => [coupon.code, coupon.stats]));
        expect(byCode).toEqual({ SAVE10: { orders: 2, discount: 110, sales: 1010 }, UNUSED: { orders: 0, discount: 0, sales: 0 } });
    });
});
