import { describe, it, expect, beforeAll, beforeEach, vi } from "vitest";
import productModel from "../models/productModel.js";
import orderModel from "../models/orderModel.js";
import notificationModel from "../models/notificationModel.js";
import userModel from "../models/userModel.js";
import { api, adminToken, createProduct, address, registerUser } from "./helpers.js";

const cloudinary = vi.hoisted(() => ({ upload: vi.fn(), destroy: vi.fn() }));
vi.mock("cloudinary", () => ({ v2: { config: vi.fn(), uploader: cloudinary } }));

const IMG = (name) => `https://res.cloudinary.com/demo/image/upload/v1/shop/${name}.jpg`;

// Search needs the text index to exist before the first query
beforeAll(() => productModel.init());

beforeEach(() => {
    vi.clearAllMocks();
    let uploads = 0;
    cloudinary.upload.mockImplementation(async () => {
        uploads += 1;
        return { secure_url: `https://res.cloudinary.com/demo/image/upload/v1/img${uploads}.jpg` };
    });
    cloudinary.destroy.mockResolvedValue({ result: "ok" });
});

const SIZES = [
    { size: "M", stock: 4 },
    { size: "L", stock: 0 },
];

// A multipart product form, as the admin panel sends it
const productForm = (req, fields = {}) => {
    const values = {
        name: "Linen Kurta",
        description: "Breathable linen",
        price: "1299",
        category: "Men",
        subCategory: "Topwear",
        sizes: JSON.stringify(SIZES),
        bestSeller: "true",
        ...fields,
    };
    for (const [key, value] of Object.entries(values)) {
        if (value !== undefined) req.field(key, value);
    }
    return req;
};

describe("GET /api/product/list", () => {
    const list = (query = {}) => api().get("/api/product/list").query(query);
    const names = (res) => res.body.products.map((p) => p.name);

    beforeEach(async () => {
        await createProduct({ name: "Blue Denim Jacket", category: "Men", subCategory: "Winterwear", price: 2500, color: "Blue", date: 1 });
        await createProduct({ name: "Red Summer Dress", category: "Women", subCategory: "Topwear", price: 1200, color: "Red", date: 2, bestSeller: true });
        await createProduct({
            name: "Kids Cotton Shorts",
            description: "Soft cotton for play",
            category: "Kids",
            subCategory: "Bottomwear",
            price: 400,
            color: "Blue",
            date: 3,
            sizes: [{ size: "S", stock: 0 }, { size: "M", stock: 2 }],
        });
    });

    it("lists every product when no parameters are given", async () => {
        const res = await list();
        expect(res.body.success).toBe(true);
        expect(names(res).sort()).toEqual(["Blue Denim Jacket", "Kids Cotton Shorts", "Red Summer Dress"]);
        expect(res.body.total).toBeUndefined();
    });

    it("filters by category, type, colour, best seller and price", async () => {
        expect(names(await list({ category: "Men,Women", sort: "newest" }))).toEqual(["Red Summer Dress", "Blue Denim Jacket"]);
        expect(names(await list({ subCategory: "Bottomwear" }))).toEqual(["Kids Cotton Shorts"]);
        expect(names(await list({ color: "Blue", sort: "price-asc" }))).toEqual(["Kids Cotton Shorts", "Blue Denim Jacket"]);
        expect(names(await list({ bestSeller: "true" }))).toEqual(["Red Summer Dress"]);
        expect(names(await list({ minPrice: 500, maxPrice: 2000 }))).toEqual(["Red Summer Dress"]);
    });

    it("filters by size only where that size is in stock", async () => {
        const res = await list({ size: "S" });
        expect(names(res).sort()).toEqual(["Blue Denim Jacket", "Red Summer Dress"]);
    });

    it("sorts by price and by newest", async () => {
        expect(names(await list({ sort: "price-desc" }))).toEqual(["Blue Denim Jacket", "Red Summer Dress", "Kids Cotton Shorts"]);
        expect(names(await list({ sort: "newest" }))).toEqual(["Kids Cotton Shorts", "Red Summer Dress", "Blue Denim Jacket"]);
    });

    it("returns one page at a time with the total", async () => {
        const first = await list({ sort: "price-asc", limit: 2, page: 1 });
        expect(first.body).toMatchObject({ success: true, total: 3, page: 1, pages: 2 });
        expect(names(first)).toEqual(["Kids Cotton Shorts", "Red Summer Dress"]);

        const second = await list({ sort: "price-asc", limit: 2, page: 2 });
        expect(names(second)).toEqual(["Blue Denim Jacket"]);
    });

    it("searches whole words across name, colour and description, best match first", async () => {
        expect(names(await list({ q: "cotton" }))).toEqual(["Kids Cotton Shorts"]);
        // "blue" is in one product's name and the other's colour; the name match ranks higher
        expect(names(await list({ q: "blue", sort: "relevant" }))).toEqual(["Blue Denim Jacket", "Kids Cotton Shorts"]);
        // the text index matches word forms too
        expect(names(await list({ q: "jackets" }))).toEqual(["Blue Denim Jacket"]);
    });

    it("falls back to matching part of the name while a word is half typed", async () => {
        expect(names(await list({ q: "dre" }))).toEqual(["Red Summer Dress"]);
        expect(names(await list({ q: "(" }))).toEqual([]);
    });

    it("combines search with filters", async () => {
        expect(names(await list({ q: "blue", category: "Kids" }))).toEqual(["Kids Cotton Shorts"]);
    });

    it("rejects bad parameters", async () => {
        expect((await list({ sort: "random" })).body).toEqual({ success: false, message: "sort: Invalid sort" });
        expect((await list({ limit: 1000 })).body.success).toBe(false);
        expect((await list({ page: 0 })).body.success).toBe(false);
    });
});

describe("GET /api/product/filters", () => {
    it("offers the colours, sizes and price range that exist", async () => {
        await createProduct({ color: "Red", price: 300, sizes: [{ size: "XL", stock: 1 }, { size: "S", stock: 1 }] });
        await createProduct({ color: "Blue", price: 900 });
        await createProduct({ price: 600 });

        const res = await api().get("/api/product/filters");

        expect(res.body).toEqual({
            success: true,
            colors: ["Blue", "Red"],
            sizes: ["S", "M", "L", "XL"],
            minPrice: 300,
            maxPrice: 900,
        });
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

    it("reports a product that does not exist", async () => {
        const res = await api().post("/api/product/single").send({ productId: "0123456789abcdef01234567" });
        expect(res.body).toEqual({ success: false, message: "product not found" });
    });
});

describe("POST /api/product/add", () => {
    const addProduct = (fields, token = adminToken()) => {
        const req = api().post("/api/product/add");
        if (token) req.set("token", token);
        return productForm(req, fields);
    };

    it("uploads all four images and saves the product with stock and details", async () => {
        const res = await addProduct({ material: "Linen", color: "White", fit: "Relaxed", occasion: "Casual", care: "Hand wash" })
            .attach("image1", Buffer.from("1"), "1.jpg")
            .attach("image2", Buffer.from("2"), "2.jpg")
            .attach("image3", Buffer.from("3"), "3.jpg")
            .attach("image4", Buffer.from("4"), "4.jpg");

        expect(res.body.success).toBe(true);
        expect(cloudinary.upload).toHaveBeenCalledTimes(4);

        const saved = (await productModel.findOne({ name: "Linen Kurta" })).toObject();
        expect(saved.image).toHaveLength(4);
        expect(saved.price).toBe(1299);
        expect(saved.sizes).toEqual(SIZES);
        expect(saved.bestSeller).toBe(true);
        expect(saved).toMatchObject({ material: "Linen", color: "White", fit: "Relaxed", occasion: "Casual", care: "Hand wash" });
    });

    it("broadcasts a notification when a new product is added", async () => {
        const customer = await registerUser();
        const res = await addProduct({}).attach("image1", Buffer.from("1"), "1.jpg");

        expect(res.body.success).toBe(true);
        const [item] = await notificationModel.find({ audience: "user", userId: customer.userId }).lean();
        expect(item).toMatchObject({ event: "product_added", title: "New arrival: Linen Kurta", link: expect.stringMatching(/^\/product\//) });
    });

    it("requires an admin", async () => {
        const res = await addProduct({}, null).attach("image1", Buffer.from("1"), "1.jpg");
        expect(res.body).toMatchObject({ success: false, authFailed: true });
        expect(cloudinary.upload).not.toHaveBeenCalled();
    });

    it("requires at least one image", async () => {
        const res = await addProduct();
        expect(res.body).toEqual({ success: false, message: "Add at least one image" });
    });

    it("only accepts image files", async () => {
        const res = await addProduct().attach("image1", Buffer.from("MZ"), "virus.exe");
        expect(res.status).toBe(400);
        expect(res.body).toEqual({ success: false, message: "Only image files can be uploaded" });
        expect(cloudinary.upload).not.toHaveBeenCalled();
    });

    it.each([
        ["[]", "sizes: Select at least one size"],
        ["not json", "sizes: Select at least one size"],
        [JSON.stringify(["M", "L"]), "sizes.0: Invalid input: expected object, received string"],
        [JSON.stringify([{ size: "M", stock: -1 }]), "sizes.0.stock: Stock can't be negative"],
        [JSON.stringify([{ size: "M", stock: 1.5 }]), "sizes.0.stock: Stock must be a whole number"],
        [JSON.stringify([{ size: "M", stock: 1 }, { size: "M", stock: 2 }]), "sizes: Each size can only be listed once"],
    ])("rejects sizes %s", async (sizes, message) => {
        const res = await addProduct({ sizes }).attach("image1", Buffer.from("1"), "1.jpg");
        expect(res.body).toEqual({ success: false, message });
        expect(await productModel.countDocuments()).toBe(0);
    });
});

describe("POST /api/product/update", () => {
    let product;

    beforeEach(async () => {
        product = await createProduct({ image: [IMG("a"), IMG("b"), IMG("c")] });
    });

    const update = (fields = {}, token = adminToken()) => {
        const req = api().post("/api/product/update");
        if (token) req.set("token", token);
        return productForm(req, { id: String(product._id), images: JSON.stringify(product.image), ...fields });
    };

    it("changes the details and stock", async () => {
        const sizes = [{ size: "S", stock: 3 }, { size: "XL", stock: 7 }];
        const res = await update({ name: "Renamed", price: "799", sizes: JSON.stringify(sizes), color: "Green", bestSeller: "false" });

        expect(res.body).toMatchObject({ success: true, message: "product updated" });
        const saved = (await productModel.findById(product._id)).toObject();
        expect(saved).toMatchObject({ name: "Renamed", price: 799, sizes, color: "Green", bestSeller: false });
        expect(saved.image).toEqual([IMG("a"), IMG("b"), IMG("c")]);
        expect(cloudinary.upload).not.toHaveBeenCalled();
        expect(cloudinary.destroy).not.toHaveBeenCalled();
    });

    it("alerts only product watchers when the price drops and stock returns", async () => {
        const watcher = await registerUser();
        const other = await registerUser();
        product.sizes = [{ size: "M", stock: 4 }, { size: "L", stock: 0 }];
        await product.save();
        await userModel.updateOne(
            { _id: watcher.userId },
            { $addToSet: { wishlist: product._id } },
        );
        const res = await update({
            price: "400",
            sizes: JSON.stringify([{ size: "M", stock: 3 }, { size: "L", stock: 5 }]),
        });

        expect(res.body.success).toBe(true);
        const watcherItems = await notificationModel.find({ audience: "user", userId: watcher.userId }).lean();
        const otherItems = await notificationModel.find({ audience: "user", userId: other.userId }).lean();
        expect(watcherItems).toHaveLength(1);
        expect(watcherItems[0]).toMatchObject({ event: "price_drop", title: "Linen Kurta" });
        expect(watcherItems[0].message).toContain("Back in stock in size L.");
        expect(otherItems).toHaveLength(0);
    });

    it("replaces one image and removes another, deleting both old files", async () => {
        const res = await update({ images: JSON.stringify([IMG("a"), IMG("b"), null]) })
            .attach("image2", Buffer.from("new"), "new.jpg");

        expect(res.body.success).toBe(true);
        const saved = await productModel.findById(product._id);
        expect(saved.image).toEqual([IMG("a"), "https://res.cloudinary.com/demo/image/upload/v1/img1.jpg"]);
        expect(cloudinary.destroy.mock.calls.map(([id]) => id).sort()).toEqual(["shop/b", "shop/c"]);
    });

    it("keeps an image file that a past order still shows", async () => {
        await orderModel.create({
            userId: "someone",
            items: [{ _id: product._id, name: product.name, image: [IMG("a"), IMG("b")], size: "M", quantity: 1 }],
            amount: 510,
            address,
            paymentMethod: "COD",
            date: Date.now(),
        });

        await update({ images: JSON.stringify([IMG("a"), null, null]) });

        expect((await productModel.findById(product._id)).image).toEqual([IMG("a")]);
        expect(cloudinary.destroy.mock.calls.map(([id]) => id)).toEqual(["shop/c"]);
    });

    it("does not accept an image URL the product doesn't have", async () => {
        const res = await update({ images: JSON.stringify(["https://evil.example/x.jpg"]) });
        expect(res.body).toEqual({ success: false, message: "Unknown image" });
        expect((await productModel.findById(product._id)).image).toHaveLength(3);
    });

    it("does not allow removing every image", async () => {
        const res = await update({ images: JSON.stringify([null, null, null, null]) });
        expect(res.body).toEqual({ success: false, message: "Add at least one image" });
        expect(cloudinary.destroy).not.toHaveBeenCalled();
    });

    it("reports a product that does not exist", async () => {
        const res = await update({ id: "0123456789abcdef01234567" });
        expect(res.body).toEqual({ success: false, message: "product not found" });
    });

    it("requires an admin", async () => {
        const res = await update({ name: "Hacked" }, null);
        expect(res.body).toMatchObject({ success: false, authFailed: true });
        expect((await productModel.findById(product._id)).name).toBe("Cotton Shirt");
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
