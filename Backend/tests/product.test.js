import { describe, it, expect, beforeEach, vi } from "vitest";
import productModel from "../models/productModel.js";
import orderModel from "../models/orderModel.js";
import { api, adminToken, createProduct, address } from "./helpers.js";

const cloudinary = vi.hoisted(() => ({ upload: vi.fn(), destroy: vi.fn() }));
vi.mock("cloudinary", () => ({ v2: { config: vi.fn(), uploader: cloudinary } }));

beforeEach(() => {
    vi.clearAllMocks();
    let uploads = 0;
    cloudinary.upload.mockImplementation(async () => {
        uploads += 1;
        return { secure_url: `https://res.cloudinary.com/demo/image/upload/v1/img${uploads}.jpg` };
    });
    cloudinary.destroy.mockResolvedValue({ result: "ok" });
});

describe("GET /api/product/list", () => {
    it("lists products", async () => {
        await createProduct({ name: "A" });
        await createProduct({ name: "B" });
        const res = await api().get("/api/product/list");
        expect(res.body.success).toBe(true);
        expect(res.body.products.map((p) => p.name).sort()).toEqual(["A", "B"]);
    });
});

describe("POST /api/product/single", () => {
    it("returns one product", async () => {
        const product = await createProduct();
        const res = await api().post("/api/product/single").send({ productId: String(product._id) });
        expect(res.body.product.name).toBe("Cotton Shirt");
    });

    it("rejects an invalid id", async () => {
        const res = await api().post("/api/product/single").send({ productId: "nope" });
        expect(res.body).toEqual({ success: false, message: "productId: Invalid id" });
    });
});

describe("POST /api/product/add", () => {
    const addProduct = (token) => {
        const req = api().post("/api/product/add");
        if (token) req.set("token", token);
        return req
            .field("name", "Linen Kurta")
            .field("description", "Breathable linen")
            .field("price", "1299")
            .field("category", "Men")
            .field("subCategory", "Topwear")
            .field("sizes", JSON.stringify(["M", "L"]))
            .field("bestSeller", "true");
    };

    it("uploads all four images and saves the product", async () => {
        const res = await addProduct(adminToken())
            .attach("image1", Buffer.from("1"), "1.jpg")
            .attach("image2", Buffer.from("2"), "2.jpg")
            .attach("image3", Buffer.from("3"), "3.jpg")
            .attach("image4", Buffer.from("4"), "4.jpg");

        expect(res.body.success).toBe(true);
        expect(cloudinary.upload).toHaveBeenCalledTimes(4);

        const saved = await productModel.findOne({ name: "Linen Kurta" });
        expect(saved.image).toHaveLength(4);
        expect(saved.price).toBe(1299);
        expect(saved.sizes).toEqual(["M", "L"]);
        expect(saved.bestSeller).toBe(true);
    });

    it("requires an admin", async () => {
        const res = await addProduct().attach("image1", Buffer.from("1"), "1.jpg");
        expect(res.body).toMatchObject({ success: false, authFailed: true });
        expect(cloudinary.upload).not.toHaveBeenCalled();
    });

    it("rejects a product without sizes", async () => {
        const res = await api()
            .post("/api/product/add")
            .set("token", adminToken())
            .field("name", "X")
            .field("description", "X")
            .field("price", "10")
            .field("category", "Men")
            .field("subCategory", "Topwear")
            .field("sizes", "[]");
        expect(res.body).toEqual({ success: false, message: "sizes: Select at least one size" });
    });
});

describe("POST /api/product/remove", () => {
    const remove = (id) => api().post("/api/product/remove").set("token", adminToken()).send({ id: String(id) });

    it("deletes the product and its Cloudinary images when no order uses it", async () => {
        const product = await createProduct();
        const res = await remove(product._id);

        expect(res.body.success).toBe(true);
        expect(await productModel.findById(product._id)).toBeNull();
        expect(cloudinary.destroy).toHaveBeenCalledWith("shop/shirt");
    });

    it("keeps the images when a past order shows them", async () => {
        const product = await createProduct();
        await orderModel.create({
            userId: "someone",
            items: [{ ...product.toObject(), size: "M", quantity: 1 }],
            amount: 510,
            address,
            paymentMethod: "COD",
            date: Date.now(),
        });

        const res = await remove(product._id);

        expect(res.body.success).toBe(true);
        expect(await productModel.findById(product._id)).toBeNull();
        expect(cloudinary.destroy).not.toHaveBeenCalled();
    });

    it("also finds orders that stored the product id as a string (pre-v2 orders)", async () => {
        const product = await createProduct();
        await orderModel.create({
            userId: "someone",
            items: [{ _id: String(product._id), name: product.name, size: "M", quantity: 1 }],
            amount: 510,
            address,
            paymentMethod: "COD",
            date: Date.now(),
        });

        await remove(product._id);
        expect(cloudinary.destroy).not.toHaveBeenCalled();
    });

    it("reports a product that does not exist", async () => {
        const res = await remove("0123456789abcdef01234567");
        expect(res.body).toEqual({ success: false, message: "product not found" });
    });
});
