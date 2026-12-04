import { describe, it, expect } from "vitest";
import notificationModel from "../models/notificationModel.js";
import orderModel from "../models/orderModel.js";
import { api, address, cartItem, createProduct, registerUser, adminToken } from "./helpers.js";

const notification = (userId, overrides = {}) => notificationModel.create({
    audience: "user",
    userId,
    type: "order",
    event: "order_shipped",
    title: "Order shipped",
    message: "Your order is on its way.",
    link: "/orders",
    ...overrides,
});

describe("notification inbox API", () => {
    it("requires customer or admin authentication", async () => {
        expect((await api().post("/api/notification/list").send({})).body.authFailed).toBe(true);
        expect((await api().post("/api/admin-notification/list").send({})).body.authFailed).toBe(true);
    });

    it("lists notifications, unread counts, and pagination for only the signed-in customer", async () => {
        const customer = await registerUser();
        const other = await registerUser();
        await notification(customer.userId);
        await notification(customer.userId, { read: true });
        await notification(other.userId);

        const list = await api().post("/api/notification/list").set("token", customer.token).send({ page: 1, limit: 1 });
        expect(list.body).toMatchObject({ success: true, total: 2, page: 1, pages: 2, unreadCount: 1 });
        expect(list.body.notifications).toHaveLength(1);

        const unread = await api().post("/api/notification/unread").set("token", customer.token).send({});
        expect(unread.body).toEqual({ success: true, count: 1 });
    });

    it("prevents reading or dismissing another customer's notification", async () => {
        const owner = await registerUser();
        const stranger = await registerUser();
        const item = await notification(owner.userId);

        const read = await api().post("/api/notification/read").set("token", stranger.token).send({ notificationId: String(item._id) });
        expect(read.body).toEqual({ success: false, message: "Notification not found" });
        expect((await notificationModel.findById(item._id)).read).toBe(false);

        const removed = await api().post("/api/notification/remove").set("token", stranger.token).send({ notificationId: String(item._id) });
        expect(removed.body.success).toBe(false);
        expect(await notificationModel.findById(item._id)).not.toBeNull();
    });

    it("marks all notifications read for the customer and provides a separate admin inbox", async () => {
        const customer = await registerUser();
        await notification(customer.userId);
        await notificationModel.create({
            audience: "admin",
            type: "order",
            event: "new_order",
            title: "New order",
            message: "An order needs processing.",
            link: "/orders",
        });

        const adminList = await api().post("/api/admin-notification/list").set("token", adminToken()).send({});
        expect(adminList.body).toMatchObject({ success: true, total: 1, unreadCount: 1 });
        expect((await api().post("/api/notification/list").set("token", customer.token).send({})).body.total).toBe(1);

        const readAll = await api().post("/api/admin-notification/read-all").set("token", adminToken()).send({});
        expect(readAll.body.success).toBe(true);
        expect((await api().post("/api/admin-notification/unread").set("token", adminToken()).send({})).body.count).toBe(0);
    });

    it("creates customer and admin alerts for a COD order", async () => {
        const customer = await registerUser();
        const product = await createProduct();

        const result = await api()
            .post("/api/order/place")
            .set("token", customer.token)
            .send({ items: [cartItem(product, "M", 1)], address });

        expect(result.body.success).toBe(true);
        const customerItems = await notificationModel.find({ audience: "user", userId: customer.userId }).lean();
        const adminItems = await notificationModel.find({ audience: "admin" }).lean();
        expect(customerItems).toEqual(expect.arrayContaining([
            expect.objectContaining({ event: "order_placed", link: "/orders" }),
        ]));
        expect(adminItems).toEqual(expect.arrayContaining([
            expect.objectContaining({ event: "new_order", link: "/orders" }),
        ]));
    });

    it("notifies the customer when an order ships and alerts admins about return requests", async () => {
        const customer = await registerUser();
        const product = await createProduct();
        const placement = await api()
            .post("/api/order/place")
            .set("token", customer.token)
            .send({ items: [cartItem(product, "M", 1)], address });
        const order = await orderModel.findOne({ userId: customer.userId });

        await api().post("/api/order/status").set("token", adminToken()).send({ orderId: String(order._id), status: "Shipped" });
        await api().post("/api/order/status").set("token", adminToken()).send({ orderId: String(order._id), status: "Delivered" });
        const returned = await api().post("/api/order/return").set("token", customer.token).send({ orderId: String(order._id), reason: "Wrong size" });

        expect(placement.body.success).toBe(true);
        expect(returned.body.success).toBe(true);
        const customerEvents = await notificationModel.find({ audience: "user", userId: customer.userId }).distinct("event");
        const adminEvents = await notificationModel.find({ audience: "admin" }).distinct("event");
        expect(customerEvents).toContain("order_shipped");
        expect(adminEvents).toContain("return_requested");
    });
});
