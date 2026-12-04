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

describe("merging the cart from before login", () => {
    let user;
    let shirt;
    let jeans;

    const merge = (cartData, token = user.token) =>
        api().post("/api/cart/merge").set("token", token).send({ cartData });
    const getCart = async () =>
        (await api().post("/api/cart/get").set("token", user.token).send({})).body.cartData;

    beforeEach(async () => {
        user = await registerUser();
        shirt = String((await createProduct())._id);
        jeans = String(
            (await createProduct({ name: "Jeans", sizes: [{ size: "M", stock: 3 }, { size: "L", stock: 0 }] }))._id,
        );
    });

    it("adds the browser's cart to the saved one", async () => {
        await api().post("/api/cart/add").set("token", user.token).send({ itemId: shirt, size: "M" });

        const res = await merge({ [shirt]: { M: 2, S: 1 }, [jeans]: { M: 1 } });

        expect(res.body).toEqual({
            success: true,
            cartData: { [shirt]: { M: 3, S: 1 }, [jeans]: { M: 1 } },
            notes: [],
        });
        expect(await getCart()).toEqual(res.body.cartData);
    });

    it("keeps quantities within the stock left and says why", async () => {
        const res = await merge({ [jeans]: { M: 5, L: 1 } });

        expect(res.body.cartData).toEqual({ [jeans]: { M: 3 } });
        expect(res.body.notes).toEqual(["Only 3 left of Jeans in size M", "Jeans in size L is sold out"]);
    });

    it("drops products and sizes that no longer exist", async () => {
        const res = await merge({ "0123456789abcdef01234567": { M: 1 }, [shirt]: { XXL: 1, M: 0 } });
        expect(res.body.cartData).toEqual({});
    });

    it("checks the cart's shape", async () => {
        const res = await merge({ "not-an-id": { M: 1 } });
        expect(res.body.success).toBe(false);

        const negative = await merge({ [shirt]: { M: -1 } });
        expect(negative.body.success).toBe(false);
    });

    it("needs a login", async () => {
        const res = await api().post("/api/cart/merge").send({ cartData: {} });
        expect(res.body).toMatchObject({ success: false, authFailed: true });
    });
});
