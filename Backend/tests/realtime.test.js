import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { createServer } from "node:http";
import jwt from "jsonwebtoken";
import { io as connectClient } from "socket.io-client";
import app from "../app.js";
import orderModel from "../models/orderModel.js";
import userModel from "../models/userModel.js";
import { attachRealtime, closeRealtime } from "../services/realtime.js";
import { api, address, cartItem, createProduct, registerUser, adminToken } from "./helpers.js";

let url;
const sockets = [];

beforeAll(async () => {
    const server = createServer(app);
    attachRealtime(server);
    await new Promise((resolve) => server.listen(0, resolve));
    url = `http://localhost:${server.address().port}`;
});

afterEach(() => {
    while (sockets.length) sockets.pop().disconnect();
});

afterAll(async () => {
    await closeRealtime();
});

// Connects with a login token; resolves once connected, rejects with the server's reason
const connect = (token) => new Promise((resolve, reject) => {
    const socket = connectClient(url, { auth: { token }, transports: ["websocket"], reconnection: false, forceNew: true });
    sockets.push(socket);
    socket.once("connect", () => resolve(socket));
    socket.once("connect_error", (error) => reject(error));
});

// Collects every event of one kind a socket receives
const collect = (socket, event) => {
    const seen = [];
    socket.on(event, (data) => seen.push(data));
    return seen;
};

// Waits until a condition holds (events arrive a moment after the request that caused them)
const until = async (check, ms = 2000) => {
    const end = Date.now() + ms;
    while (!check()) {
        if (Date.now() > end) throw new Error("timed out waiting for live update");
        await new Promise((resolve) => setTimeout(resolve, 20));
    }
};

const pause = (ms = 250) => new Promise((resolve) => setTimeout(resolve, ms));

const placeOrder = async (customer) => {
    const product = await createProduct();
    const res = await api().post("/api/order/place").set("token", customer.token).send({ items: [cartItem(product, "M", 1)], address });
    expect(res.body.success).toBe(true);
    return orderModel.findOne({ userId: customer.userId });
};

describe("live updates: signing in", () => {
    it("refuses connections without a good login", async () => {
        await expect(connect(undefined)).rejects.toThrow("Not Authorized");
        await expect(connect("not-a-token")).rejects.toThrow();

        const customer = await registerUser();
        const expired = jwt.sign({ id: customer.userId, sv: 0, exp: Math.floor(Date.now() / 1000) - 10 }, process.env.JWT_SECRET);
        await expect(connect(expired)).rejects.toThrow("Session expired");

        const wrongAdmin = jwt.sign({ role: "admin", email: "someone@else.com" }, process.env.JWT_SECRET, { expiresIn: "1h" });
        await expect(connect(wrongAdmin)).rejects.toThrow("Not Authorized");
    });

    it("refuses a login from before a password change", async () => {
        const customer = await registerUser();
        const old = jwt.sign({ id: customer.userId, sv: 0 }, process.env.JWT_SECRET, { expiresIn: "1h" });
        await userModel.updateOne({ _id: customer.userId }, { sessionVersion: 1 });
        await expect(connect(old)).rejects.toThrow("password was changed");
    });

    it("ends the connection when the login runs out", async () => {
        const customer = await registerUser();
        const shortLived = jwt.sign({ id: customer.userId, sv: 0 }, process.env.JWT_SECRET, { expiresIn: 1 });
        const socket = await connect(shortLived);
        let reason = null;
        socket.on("disconnect", (why) => { reason = why; });
        await until(() => reason !== null, 2500);
        expect(reason).toBe("io server disconnect");
    });
});

describe("live updates: orders and notifications", () => {
    it("tells the customer and the admin about a new order, and no one else", async () => {
        const customer = await registerUser();
        const stranger = await registerUser();
        const mine = collect(await connect(customer.token), "order");
        const theirs = collect(await connect(stranger.token), "order");
        const admin = await connect(adminToken());
        const adminOrders = collect(admin, "order");
        const adminInbox = collect(admin, "notification");

        const order = await placeOrder(customer);

        await until(() => mine.length > 0 && adminOrders.length > 0 && adminInbox.length > 0);
        expect(mine[0]).toEqual({ orderId: String(order._id), removed: false });
        expect(adminOrders[0].orderId).toBe(String(order._id));
        expect(adminInbox[0]).toMatchObject({ audience: "admin", event: "new_order" });
        await pause();
        expect(theirs).toEqual([]);
    });

    it("pushes status changes and the customer's notification as they happen", async () => {
        const customer = await registerUser();
        const order = await placeOrder(customer);
        const socket = await connect(customer.token);
        const orders = collect(socket, "order");
        const inbox = collect(socket, "notification");

        await api().post("/api/order/status").set("token", adminToken()).send({ orderId: String(order._id), status: "Packing" });
        await until(() => orders.length === 1);
        // Packing has no notification, but the order page still hears about it
        await pause();
        expect(inbox).toEqual([]);

        await api().post("/api/order/status").set("token", adminToken()).send({ orderId: String(order._id), status: "Shipped" });
        await until(() => orders.length === 2 && inbox.length === 1);
        expect(inbox[0]).toMatchObject({ event: "order_shipped", read: false, link: "/orders" });
        expect(String(inbox[0].userId)).toBe(customer.userId);
    });

    it("tells the admin when a customer cancels", async () => {
        const customer = await registerUser();
        const order = await placeOrder(customer);
        const admin = await connect(adminToken());
        const orders = collect(admin, "order");
        const inbox = collect(admin, "notification");

        const res = await api().post("/api/order/cancel").set("token", customer.token).send({ orderId: String(order._id) });
        expect(res.body.success).toBe(true);
        await until(() => orders.length > 0 && inbox.length > 0);
        expect(orders[0].orderId).toBe(String(order._id));
    });

    it("keeps other tabs' unread counts in step when messages are read", async () => {
        const customer = await registerUser();
        await placeOrder(customer);
        const otherTab = collect(await connect(customer.token), "notifications:changed");
        const admin = collect(await connect(adminToken()), "notifications:changed");

        await api().post("/api/notification/read-all").set("token", customer.token).send({});
        await until(() => otherTab.length === 1);
        await pause();
        expect(admin).toEqual([]);

        await api().post("/api/admin-notification/read-all").set("token", adminToken()).send({});
        await until(() => admin.length === 1);
        expect(otherTab).toHaveLength(1);
    });
});
