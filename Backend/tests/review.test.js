import { describe, it, expect, beforeEach } from "vitest";
import orderModel from "../models/orderModel.js";
import productModel from "../models/productModel.js";
import reviewModel from "../models/reviewModel.js";
import { api, registerUser, adminToken, createProduct, address, cartItem } from "./helpers.js";
import { displayName } from "../controllers/reviewController.js";

let user;
let product;

const post = (path, body, token = user.token) => api().post(`/api/review/${path}`).set("token", token).send(body);
const list = (query) => api().get("/api/review/list").query({ productId: String(product._id), ...query });
const review = (overrides = {}) => ({ productId: String(product._id), rating: 4, comment: "Lovely fabric, fits well.", ...overrides });

// Places a cash on delivery order of the product for this customer and moves it to status
const buy = async (customer, status = "Delivered", size = "M") => {
    const res = await api().post("/api/order/place").set("token", customer.token).send({ items: [cartItem(product, size, 1)], address });
    expect(res.body.success).toBe(true);
    const order = await orderModel.findOne({ userId: customer.userId }).sort({ date: -1 });
    for (const step of ["Packing", "Shipped", "Out for delivery", "Delivered"]) {
        if (order.status === status) break;
        await api().post("/api/order/status").set("token", adminToken()).send({ orderId: String(order._id), status: step });
        order.status = step;
    }
    return order;
};

beforeEach(async () => {
    user = await registerUser({ name: "Asha Verma" });
    product = await createProduct();
});

describe("who can review", () => {
    it("lets a customer review a product once it was delivered to them", async () => {
        await buy(user);

        expect((await post("mine", { productId: String(product._id) })).body).toEqual({ success: true, canReview: true, review: null });
        const res = await post("save", review({ title: "Great shirt", fit: "true" }));

        expect(res.body).toMatchObject({ success: true, message: "Thanks for your review!" });
        expect(res.body.review).toMatchObject({ name: "Asha V.", rating: 4, title: "Great shirt", fit: "true", size: "M" });
        expect(res.body.review.userId).toBeUndefined();
    });

    it("refuses customers who haven't received the product", async () => {
        await buy(user, "Shipped");
        expect((await post("mine", { productId: String(product._id) })).body.canReview).toBe(false);

        const res = await post("save", review());
        expect(res.body).toEqual({ success: false, message: "You can review this product once your order of it has been delivered" });
        expect(await reviewModel.countDocuments()).toBe(0);
    });

    it("refuses customers who bought something else", async () => {
        const other = await createProduct({ name: "Other" });
        await api().post("/api/order/place").set("token", user.token).send({ items: [cartItem(other, "M", 1)], address });
        const res = await post("save", review());
        expect(res.body.success).toBe(false);
    });

    it("counts orders from before v2, which store the product id as a string", async () => {
        await orderModel.create({
            userId: user.userId, items: [{ _id: String(product._id), name: "Cotton Shirt", price: 500, size: "L", quantity: 1 }],
            amount: 510, address, status: "Delivered", paymentMethod: "COD", payment: true, date: Date.now(),
        });
        const res = await post("save", review());
        expect(res.body.review.size).toBe("L");
    });

    it("needs a login", async () => {
        const res = await api().post("/api/review/save").send(review());
        expect(res.body.authFailed).toBe(true);
    });

    it("checks the rating and comment", async () => {
        await buy(user);
        expect((await post("save", review({ rating: undefined }))).body.message).toBe("rating: Choose a star rating");
        expect((await post("save", review({ rating: 6 }))).body.success).toBe(false);
        expect((await post("save", review({ comment: "ok" }))).body.message).toMatch(/at least 10 characters/);
    });
});

describe("saving and removing", () => {
    it("keeps one review per customer: saving again edits it", async () => {
        await buy(user);
        await post("save", review({ rating: 2, title: "Hmm", fit: "small" }));
        const res = await post("save", review({ rating: 5, comment: "Changed my mind, it's great." }));

        expect(res.body.message).toBe("Review updated");
        expect(await reviewModel.countDocuments()).toBe(1);
        // Fields left out of the edit are cleared
        expect(res.body.review.rating).toBe(5);
        expect(res.body.review).not.toHaveProperty("title");
        expect(res.body.review).not.toHaveProperty("fit");
        expect((await post("mine", { productId: String(product._id) })).body.review.rating).toBe(5);
    });

    it("keeps the product's average rating and count up to date", async () => {
        const other = await registerUser({ name: "Ravi" });
        await buy(user);
        await buy(other);

        await post("save", review({ rating: 5 }));
        await post("save", review({ rating: 2 }), other.token);
        let saved = await productModel.findById(product._id);
        expect([saved.ratingAvg, saved.ratingCount]).toEqual([3.5, 2]);

        expect((await post("remove", { productId: String(product._id) })).body).toEqual({ success: true, message: "Review deleted" });
        saved = await productModel.findById(product._id);
        expect([saved.ratingAvg, saved.ratingCount]).toEqual([2, 1]);

        await post("remove", { productId: String(product._id) }, other.token);
        saved = await productModel.findById(product._id);
        expect([saved.ratingAvg, saved.ratingCount]).toEqual([0, 0]);
    });

    it("can't remove a review that doesn't exist", async () => {
        const res = await post("remove", { productId: String(product._id) });
        expect(res.body).toEqual({ success: false, message: "You haven't reviewed this product" });
    });

    it("removes a product's reviews with the product", async () => {
        await buy(user);
        await post("save", review());
        await api().post("/api/product/remove").set("token", adminToken()).send({ id: String(product._id) });
        expect(await reviewModel.countDocuments()).toBe(0);
    });
});

describe("listing", () => {
    beforeEach(async () => {
        // Seven reviews: ratings 5,5,4,3,1,5,2 with a mix of fits
        const fits = ["true", "true", "small", undefined, "large", "true", "small"];
        const ratings = [5, 5, 4, 3, 1, 5, 2];
        await reviewModel.insertMany(ratings.map((rating, index) => ({
            productId: product._id, userId: `u${index}`, name: `Shopper ${index}`, rating, comment: `Review number ${index}`,
            ...(fits[index] ? { fit: fits[index] } : {}),
            createdAt: new Date(Date.UTC(2026, 0, index + 1)),
        })));
    });

    it("pages reviews newest first, with a summary of all of them", async () => {
        const res = await list();
        expect(res.body.success).toBe(true);
        expect(res.body.reviews.map((item) => item.comment)).toEqual([6, 5, 4, 3, 2].map((n) => `Review number ${n}`));
        expect(res.body.summary).toEqual({
            average: 3.6, count: 7,
            stars: { 1: 1, 2: 1, 3: 1, 4: 1, 5: 3 },
            fit: { small: 2, true: 3, large: 1 },
        });
        expect(res.body.pages).toBe(2);

        const second = await list({ page: 2 });
        expect(second.body.reviews).toHaveLength(2);
    });

    it("sorts by rating", async () => {
        expect((await list({ sort: "highest" })).body.reviews.map((item) => item.rating)).toEqual([5, 5, 5, 4, 3]);
        expect((await list({ sort: "lowest" })).body.reviews.map((item) => item.rating)).toEqual([1, 2, 3, 4, 5]);
    });

    it("answers for a product without reviews", async () => {
        const empty = await createProduct({ name: "New" });
        const res = await api().get("/api/review/list").query({ productId: String(empty._id) });
        expect(res.body).toMatchObject({ success: true, reviews: [], pages: 1, summary: { average: 0, count: 0 } });
    });

    it("rejects a bad product id", async () => {
        const res = await api().get("/api/review/list").query({ productId: "nope" });
        expect(res.body.success).toBe(false);
    });
});

describe("product list", () => {
    it("sorts by rating, best first", async () => {
        await productModel.deleteMany({});
        await createProduct({ name: "Okay", ratingAvg: 3.9, ratingCount: 40 });
        await createProduct({ name: "Best", ratingAvg: 4.8, ratingCount: 3 });
        await createProduct({ name: "Best but more reviews", ratingAvg: 4.8, ratingCount: 30 });
        await createProduct({ name: "Unrated" });

        const res = await api().get("/api/product/list").query({ sort: "rating" });
        expect(res.body.products.map((item) => item.name)).toEqual(["Best but more reviews", "Best", "Okay", "Unrated"]);
    });
});

describe("display names", () => {
    it("shows the first name and last initial", () => {
        expect(displayName("Asha Verma")).toBe("Asha V.");
        expect(displayName("  ravi  kumar singh ")).toBe("ravi S.");
        expect(displayName("Ravi")).toBe("Ravi");
        expect(displayName("")).toBe("Customer");
    });
});
