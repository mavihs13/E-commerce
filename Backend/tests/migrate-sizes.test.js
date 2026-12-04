import { describe, it, expect, beforeEach } from "vitest";
import mongoose from "mongoose";
import productModel from "../models/productModel.js";
import { migrateSizes, convertSizes } from "../scripts/migrate-sizes.js";

const collection = () => mongoose.connection.collection("products");

const insertOld = (name, sizes) =>
    collection().insertOne({ name, description: "d", price: 100, image: ["x"], category: "Men", subCategory: "Topwear", sizes, date: 1 });

describe("migrate-sizes", () => {
    beforeEach(async () => {
        await insertOld("Old Shirt", ["S", "M"]);
        await insertOld("New Shirt", [{ size: "L", stock: 4 }]);
    });

    it("converts plain sizes and leaves converted products alone", async () => {
        const changes = await migrateSizes(collection(), { stock: 7 });

        expect(changes.map((change) => change.name)).toEqual(["Old Shirt"]);
        const products = await productModel.find().sort({ name: 1 }).lean();
        expect(products.map((p) => [p.name, p.sizes])).toEqual([
            ["New Shirt", [{ size: "L", stock: 4 }]],
            ["Old Shirt", [{ size: "S", stock: 7 }, { size: "M", stock: 7 }]],
        ]);
    });

    it("changes nothing on a dry run", async () => {
        const changes = await migrateSizes(collection(), { dryRun: true });

        expect(changes[0].sizes).toEqual([{ size: "S", stock: 10 }, { size: "M", stock: 10 }]);
        expect((await collection().findOne({ name: "Old Shirt" })).sizes).toEqual(["S", "M"]);
    });

    it("does nothing the second time", async () => {
        await migrateSizes(collection());
        expect(await migrateSizes(collection())).toEqual([]);
    });

    it("converts a list mixing both formats", () => {
        expect(convertSizes(["S", { size: "M", stock: 2 }], 5)).toEqual([{ size: "S", stock: 5 }, { size: "M", stock: 2 }]);
    });
});
