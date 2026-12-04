import { describe, it, expect, beforeEach } from "vitest";
import { api, registerUser, createProduct } from "./helpers.js";

describe("cart", () => {
    let user;
    let productId;

    const post = (path, body) => api().post(`/api/cart/${path}`).set("token", user.token).send(body);
    const getCart = async () => (await post("get", {})).body.cartData;

    beforeEach(async () => {
        user = await registerUser();
        productId = String((await createProduct())._id);
    });

    it("adds items and counts repeats per size", async () => {
        await post("add", { itemId: productId, size: "M" });
        await post("add", { itemId: productId, size: "M" });
        await post("add", { itemId: productId, size: "L" });

        expect(await getCart()).toEqual({ [productId]: { M: 2, L: 1 } });
    });

    it("sets a quantity", async () => {
        await post("add", { itemId: productId, size: "M" });
        const res = await post("update", { itemId: productId, size: "M", quantity: 5 });

        expect(res.body.success).toBe(true);
        expect(await getCart()).toEqual({ [productId]: { M: 5 } });
    });

    it("sets a quantity for an item not yet in the cart", async () => {
        const res = await post("update", { itemId: productId, size: "S", quantity: 1 });
        expect(res.body.success).toBe(true);
        expect(await getCart()).toEqual({ [productId]: { S: 1 } });
    });

    it("rejects an invalid product id", async () => {
        const res = await post("add", { itemId: "123", size: "M" });
        expect(res.body).toEqual({ success: false, message: "itemId: Invalid id" });
    });

    it("rejects a negative quantity", async () => {
        const res = await post("update", { itemId: productId, size: "M", quantity: -1 });
        expect(res.body.success).toBe(false);
        expect(res.body.message).toMatch(/^quantity:/);
    });

    it("requires a login", async () => {
        const res = await api().post("/api/cart/add").send({ itemId: productId, size: "M" });
        expect(res.body).toMatchObject({ success: false, authFailed: true });
    });
});
