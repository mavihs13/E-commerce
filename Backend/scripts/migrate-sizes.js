// One-off: converts products saved before v2, whose sizes are plain strings
// (["S", "M"]), to sizes with a stock count ([{ size: "S", stock: 10 }, ...]).
//
//   npm run migrate:sizes -- --dry-run      show what would change, change nothing
//   npm run migrate:sizes -- --stock=25     give every converted size 25 in stock (default 10)
//
// Safe to run more than once: products already converted are left alone.
import "dotenv/config";
import mongoose from "mongoose";
import { pathToFileURL } from "node:url";

export const DEFAULT_STOCK = 10;

// Products whose sizes list still holds a plain string
export const LEGACY_SIZES_FILTER = { sizes: { $type: "string" } };

export const convertSizes = (sizes, stock) =>
    sizes.map((size) => (typeof size === "string" ? { size, stock } : size));

// `collection` is the raw MongoDB collection: the Mongoose model can't read the old format
export const migrateSizes = async (collection, { stock = DEFAULT_STOCK, dryRun = false } = {}) => {
    const products = await collection.find(LEGACY_SIZES_FILTER, { projection: { name: 1, sizes: 1 } }).toArray();
    const changes = products.map((product) => ({
        _id: product._id,
        name: product.name,
        sizes: convertSizes(product.sizes, stock),
    }));

    if (!dryRun && changes.length > 0) {
        await collection.bulkWrite(
            changes.map((change) => ({
                updateOne: { filter: { _id: change._id }, update: { $set: { sizes: change.sizes } } },
            })),
        );
    }
    return changes;
};

const parseArgs = (args) => {
    const stockArg = args.find((arg) => arg.startsWith("--stock="));
    const stock = stockArg ? Number(stockArg.split("=")[1]) : DEFAULT_STOCK;
    if (!Number.isInteger(stock) || stock < 0) {
        throw new Error("--stock must be a whole number, 0 or more");
    }
    return { stock, dryRun: args.includes("--dry-run") };
};

const main = async () => {
    const options = parseArgs(process.argv.slice(2));
    if (!process.env.MONGODB_URL) {
        throw new Error("MONGODB_URL is not set (see Backend/.env.example)");
    }

    await mongoose.connect(`${process.env.MONGODB_URL}/e-commerce`);
    try {
        const changes = await migrateSizes(mongoose.connection.collection("products"), options);
        for (const change of changes) {
            console.log(`${change.name}: ${change.sizes.map((entry) => `${entry.size}=${entry.stock}`).join(", ")}`);
        }
        const verb = options.dryRun ? "Would convert" : "Converted";
        console.log(`${verb} ${changes.length} product(s).${options.dryRun ? " Nothing was changed (--dry-run)." : ""}`);
    } finally {
        await mongoose.disconnect();
    }
};

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    main().catch((error) => {
        console.error(error.message);
        process.exit(1);
    });
}
