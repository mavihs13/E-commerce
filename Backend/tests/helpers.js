import request from "supertest";
import jwt from "jsonwebtoken";
import app from "../app.js";
import productModel from "../models/productModel.js";
import userModel from "../models/userModel.js";

export const api = () => request(app);

let userCount = 0;

// Registers a customer through the API and returns their token and id.
// Their email is marked confirmed, as checkout needs, unless verified is false.
export const registerUser = async ({ verified = true, ...overrides } = {}) => {
    userCount += 1;
    const body = {
        name: "Test User",
        email: `user${userCount}@test.com`,
        password: "secret123",
        ...overrides,
    };
    const res = await api().post("/api/user/register").send(body);
    if (!res.body.success) throw new Error(`registerUser failed: ${res.body.message}`);
    const user = await userModel.findOne({ email: body.email }).collation({ locale: "en", strength: 2 });
    if (!user) throw new Error("registerUser failed to create a test user");

    let token;
    if (verified) {
        user.emailVerified = true;
        await user.save();
        const login = await api().post("/api/user/login").send(body);
        if (!login.body.success) throw new Error(`registerUser login failed: ${login.body.message}`);
        token = login.body.token;
    } else {
        token = jwt.sign(
            { id: user._id, sv: user.sessionVersion ?? 0 },
            process.env.JWT_SECRET,
            { expiresIn: "7d" },
        );
    }

    return { ...body, token, userId: String(user._id) };
};

export const adminToken = () =>
    jwt.sign({ role: "admin", email: process.env.ADMIN_EMAIL }, process.env.JWT_SECRET, { expiresIn: "1h" });

export const createProduct = (overrides = {}) =>
    productModel.create({
        name: "Cotton Shirt",
        description: "A shirt",
        price: 500,
        image: ["https://res.cloudinary.com/demo/image/upload/v1712345678/shop/shirt.jpg"],
        category: "Men",
        subCategory: "Topwear",
        sizes: [
            { size: "S", stock: 10 },
            { size: "M", stock: 10 },
            { size: "L", stock: 10 },
        ],
        bestSeller: false,
        date: Date.now(),
        ...overrides,
    });

export const address = {
    firstName: "Asha",
    lastName: "Verma",
    email: "asha@test.com",
    street: "12 MG Road",
    city: "Bengaluru",
    state: "Karnataka",
    zipcode: "560001",
    country: "India",
    phone: "9876543210",
};

// The store sends whole product objects in an order; mimic that, with a tampered price
export const cartItem = (product, size, quantity) => ({
    ...product.toObject(),
    _id: String(product._id),
    price: 1,
    size,
    quantity,
});
