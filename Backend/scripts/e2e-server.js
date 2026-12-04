// The API for the end-to-end tests (e2e/): an in-memory database with a few products and
// one shopper whose email is confirmed. Rate limits stay on, so the tests also show that
// normal shopping doesn't run into them. Not for real use.
//
// Run from Backend/: node scripts/e2e-server.js   (port E2E_API_PORT, default 4180)
import { createServer } from "node:http";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import bcrypt from "bcrypt";

const SHOPPER = { name: "Asha Verma", email: "shopper@e2e.test", password: "shopper-pass-1" };
const ADMIN = { email: "admin@e2e.test", password: "admin-pass-e2e-1" };

Object.assign(process.env, {
    NODE_ENV: "development",
    JWT_SECRET: "e2e-secret-e2e-secret-e2e-secret-e2e",
    ADMIN_EMAIL: ADMIN.email,
    ADMIN_PASSWORD: ADMIN.password,
    STORE_URL: "http://localhost:4181",
    STYLIST_ENABLED: "false",
});

const port = Number(process.env.E2E_API_PORT) || 4180;
const mongo = await MongoMemoryServer.create();
await mongoose.connect(mongo.getUri(), { dbName: "e-commerce" });

const { default: app } = await import("../app.js");
const { attachRealtime } = await import("../services/realtime.js");
const { default: productModel } = await import("../models/productModel.js");
const { default: userModel } = await import("../models/userModel.js");

// A plain coloured picture, so the tests need no image files or network
const picture = (color, label) =>
    "data:image/svg+xml," +
    encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500"><rect width="400" height="500" fill="${color}"/><text x="200" y="260" font-family="sans-serif" font-size="28" text-anchor="middle" fill="#fff">${label}</text></svg>`,
    );

const products = [
    ["Linen Summer Shirt", 1299, "Men", "Topwear", "#6b7f5e"],
    ["Cotton Wrap Dress", 1899, "Women", "Topwear", "#b5654a"],
    ["Relaxed Chinos", 1499, "Men", "Bottomwear", "#8a7a63"],
    ["Kids Fleece Hoodie", 999, "Kids", "Winterwear", "#4d6a8a"],
];
await productModel.init();
await productModel.insertMany(
    products.map(([name, price, category, subCategory, color], index) => ({
        name,
        description: `${name}, made to last.`,
        price,
        image: [picture(color, name)],
        category,
        subCategory,
        sizes: ["S", "M", "L"].map((size) => ({ size, stock: 10 })),
        bestSeller: index < 2,
        date: Date.now() - index * 1000,
    })),
);

await userModel.create({
    name: SHOPPER.name,
    email: SHOPPER.email,
    password: await bcrypt.hash(SHOPPER.password, 10),
    emailVerified: true,
});

const server = createServer(app);
attachRealtime(server);
server.listen(port, () => console.log(`E2E API ready on ${port}`));

const stop = async () => {
    server.close();
    await mongoose.disconnect();
    await mongo.stop();
    process.exit(0);
};
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
