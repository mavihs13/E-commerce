import { describe, it, expect } from "vitest";
import jwt from "jsonwebtoken";
import userModel from "../models/userModel.js";
import { api, registerUser, adminToken } from "./helpers.js";

const secret = () => process.env.JWT_SECRET;
const DAY = 24 * 60 * 60;

describe("POST /api/user/register", () => {
    it("creates an unverified user without issuing a login token", async () => {
        const res = await api()
            .post("/api/user/register")
            .send({ name: "Asha", email: "asha@test.com", password: "secret123" });

        expect(res.body.success).toBe(true);
        expect(res.status).toBe(202);
        expect(res.body.token).toBeUndefined();
        const user = await userModel.findOne({ email: "asha@test.com" });
        expect(user.emailVerified).toBe(false);
        expect(user.emailVerifyToken).toMatch(/^[a-f\d]{64}$/);
        expect(user.emailVerifyExpires.getTime()).toBeGreaterThan(Date.now());
    });

    it("stores a hashed password, not the plain one", async () => {
        await registerUser({ email: "hash@test.com", password: "secret123" });
        const user = await userModel.findOne({ email: "hash@test.com" });
        expect(user.password).not.toBe("secret123");
        expect(user.password).toMatch(/^\$2[aby]\$/);
    });

    it("returns the same registration response for an address that is already registered", async () => {
        const first = await api()
            .post("/api/user/register")
            .send({ name: "Asha", email: "taken@test.com", password: "secret123" });
        const res = await api()
            .post("/api/user/register")
            .send({ name: "Other", email: "taken@test.com", password: "secret123" });
        expect(res.body).toEqual(first.body);
        expect(res.status).toBe(first.status);
    });

    it("rejects an invalid email", async () => {
        const res = await api()
            .post("/api/user/register")
            .send({ name: "A", email: "not-an-email", password: "secret123" });
        expect(res.body).toEqual({ success: false, message: "email: Please enter a valid email" });
    });

    it("rejects a short password", async () => {
        const res = await api()
            .post("/api/user/register")
            .send({ name: "A", email: "a@test.com", password: "123" });
        expect(res.body).toEqual({ success: false, message: "password: Password must be at least 6 characters" });
    });
});

describe("POST /api/user/login", () => {
    it("logs in with the right password", async () => {
        const user = await registerUser();
        const res = await api().post("/api/user/login").send({ email: user.email, password: user.password });
        expect(res.body.success).toBe(true);
        expect(jwt.verify(res.body.token, secret()).id).toBe(user.userId);
    });

    it("rejects a wrong password", async () => {
        const user = await registerUser();
        const res = await api().post("/api/user/login").send({ email: user.email, password: "wrong-password" });
        expect(res.body.success).toBe(false);
        expect(res.body.token).toBeUndefined();
    });

    it("rejects an unknown email", async () => {
        const res = await api().post("/api/user/login").send({ email: "nobody@test.com", password: "secret123" });
        expect(res.body).toMatchObject({ success: false, message: "Invalid email or password" });
    });

    it("does not issue a token before the customer's email is verified", async () => {
        const user = await registerUser({ verified: false });
        const res = await api().post("/api/user/login").send({ email: user.email, password: user.password });
        expect(res.body).toMatchObject({ success: false, needsVerification: true });
        expect(res.body.token).toBeUndefined();
    });
});

describe("POST /api/user/admin", () => {
    it("returns an admin token that expires in 12 hours", async () => {
        const res = await api()
            .post("/api/user/admin")
            .send({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });

        expect(res.body.success).toBe(true);
        const decoded = jwt.verify(res.body.token, secret());
        expect(decoded).toMatchObject({ role: "admin", email: process.env.ADMIN_EMAIL });
        expect(decoded.exp - decoded.iat).toBe(DAY / 2);
    });

    it("rejects a wrong password", async () => {
        const res = await api().post("/api/user/admin").send({ email: process.env.ADMIN_EMAIL, password: "nope" });
        expect(res.body.success).toBe(false);
    });
});

describe("customer auth middleware", () => {
    const getCart = (token) => {
        const req = api().post("/api/cart/get").send({});
        return token ? req.set("token", token) : req;
    };

    it("accepts a valid token", async () => {
        const user = await registerUser();
        const res = await getCart(user.token);
        expect(res.body).toEqual({ success: true, cartData: {} });
    });

    it("flags a missing token so the store can log out", async () => {
        const res = await getCart();
        expect(res.body).toMatchObject({ success: false, authFailed: true });
    });

    it("rejects tokens issued without an expiry (pre-v2 tokens)", async () => {
        const user = await registerUser();
        const res = await getCart(jwt.sign({ id: user.userId }, secret()));
        expect(res.body).toMatchObject({ success: false, authFailed: true });
    });

    it("rejects an expired token", async () => {
        const user = await registerUser();
        const expired = jwt.sign({ id: user.userId, exp: Math.floor(Date.now() / 1000) - 10 }, secret());
        const res = await getCart(expired);
        expect(res.body).toEqual({ success: false, message: "Session expired. Login again.", authFailed: true });
    });

    it("rejects a token signed with another secret", async () => {
        const res = await getCart(jwt.sign({ id: "x" }, "other-secret", { expiresIn: "1h" }));
        expect(res.body).toMatchObject({ success: false, authFailed: true });
    });
});

describe("admin auth middleware", () => {
    const listOrders = (token) => api().post("/api/order/list").set("token", token).send({});

    it("accepts an admin token", async () => {
        const res = await listOrders(adminToken());
        expect(res.body).toMatchObject({ success: true, orders: [], total: 0 });
    });

    it("rejects a customer token", async () => {
        const user = await registerUser();
        const res = await listOrders(user.token);
        expect(res.body).toMatchObject({ success: false, authFailed: true });
    });

    it("rejects the old email+password token format", async () => {
        const legacy = jwt.sign(process.env.ADMIN_EMAIL + process.env.ADMIN_PASSWORD, secret());
        const res = await listOrders(legacy);
        expect(res.body).toMatchObject({ success: false, authFailed: true });
    });

    it("rejects an expired admin token", async () => {
        const expired = jwt.sign(
            { role: "admin", email: process.env.ADMIN_EMAIL, exp: Math.floor(Date.now() / 1000) - 10 },
            secret(),
        );
        const res = await listOrders(expired);
        expect(res.body).toEqual({ success: false, message: "Session expired, Login Again", authFailed: true });
    });
});
