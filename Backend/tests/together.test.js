import { describe, it, expect, beforeEach } from "vitest";
import orderModel from "../models/orderModel.js";
import productModel from "../models/productModel.js";
import { api, createProduct, address } from "./helpers.js";

let shirt, jeans, belt, socks, cap;

// Saves an order of these products (status and payment can be overridden)
const ordered = (products, overrides = {}) =>
    orderModel.create({
        userId: "u1",
        items: products.map((product) => ({ _id: product._id, name: product.name, price: product.price, size: "M", quantity: 1 })),
        amount: 1, address, paymentMethod: "COD", payment: false, date: Date.now(), status: "Order Placed",
        ...overrides,
    });

const together = (product) => api().get("/api/product/together").query({ productId: String(product._id) });

beforeEach(async () => {
    [shirt, jeans, belt, socks, cap] = await Promise.all(["Shirt", "Jeans", "Belt", "Socks", "Cap"].map((name) => createProduct({ name })));
});

describe("frequently bought together", () => {
    it("lists products from the same orders, most orders first", async () => {
        await ordered([shirt, jeans, belt]);
        await ordered([shirt, jeans]);
        // Two sizes of the same product in one order count as one order
        await ordered([shirt, jeans, jeans, socks]);
        await ordered([jeans, cap]); // no shirt

        const res = await together(shirt);
        expect(res.body).toEqual({
            success: true,
            products: [
                { productId: String(jeans._id), orders: 3 },
                // Ties go by id, which follows creation order here
                ...[belt, socks].map((product) => ({ productId: String(product._id), orders: 1 })).sort((a, b) => a.productId.localeCompare(b.productId)),
            ],
        });
    });

    it("leaves out cancelled and unpaid online orders", async () => {
        await ordered([shirt, belt], { status: "Cancelled" });
        await ordered([shirt, socks], { paymentMethod: "Stripe", payment: false });
        await ordered([shirt, cap], { paymentMethod: "Stripe", payment: true });

        expect((await together(shirt)).body.products.map((row) => row.productId)).toEqual([String(cap._id)]);
    });

    it("leaves out products removed or sold out", async () => {
        await ordered([shirt, belt, socks]);
        await productModel.deleteOne({ _id: belt._id });
        await productModel.updateOne({ _id: socks._id }, { $set: { "sizes.$[].stock": 0 } });

        expect((await together(shirt)).body.products).toEqual([]);
    });

    it("counts orders from before v2, which store product ids as strings", async () => {
        await orderModel.create({
            userId: "u1", items: [{ _id: String(shirt._id) }, { _id: String(cap._id) }],
            amount: 1, address, paymentMethod: "COD", payment: true, date: Date.now(), status: "Delivered",
        });
        expect((await together(shirt)).body.products).toEqual([{ productId: String(cap._id), orders: 1 }]);
    });

    it("shows at most four", async () => {
        const more = await Promise.all(["A", "B", "C", "D", "E"].map((name) => createProduct({ name })));
        await ordered([shirt, ...more]);
        expect((await together(shirt)).body.products).toHaveLength(4);
    });

    it("rejects a bad id", async () => {
        const res = await api().get("/api/product/together").query({ productId: "x" });
        expect(res.body.success).toBe(false);
    });
});
