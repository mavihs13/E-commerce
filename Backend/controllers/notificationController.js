import notificationModel from "../models/notificationModel.js";

const audienceFilter = (audience, userId) =>
    audience === "admin" ? { audience: "admin" } : { audience: "user", userId };

const handlers = (audience) => {
    const filterFor = (req) => audienceFilter(audience, req.userId);

    return {
        list: async (req, res) => {
            const { page, limit, unreadOnly } = req.body;
            const filter = { ...filterFor(req), ...(unreadOnly ? { read: false } : {}) };
            const [notifications, total, unreadCount] = await Promise.all([
                notificationModel.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
                notificationModel.countDocuments(filter),
                notificationModel.countDocuments({ ...filterFor(req), read: false }),
            ]);
            res.json({ success: true, notifications, total, page, pages: Math.max(1, Math.ceil(total / limit)), unreadCount });
        },
        unread: async (req, res) => {
            const count = await notificationModel.countDocuments({ ...filterFor(req), read: false });
            res.json({ success: true, count });
        },
        read: async (req, res) => {
            const notification = await notificationModel.findOneAndUpdate(
                { ...filterFor(req), _id: req.body.notificationId },
                { $set: { read: true, readAt: new Date() } },
                { returnDocument: "after" },
            );
            res.json(notification
                ? { success: true, notification }
                : { success: false, message: "Notification not found" });
        },
        readAll: async (req, res) => {
            await notificationModel.updateMany(
                { ...filterFor(req), read: false },
                { $set: { read: true, readAt: new Date() } },
            );
            res.json({ success: true });
        },
        remove: async (req, res) => {
            const notification = await notificationModel.findOneAndDelete({
                ...filterFor(req),
                _id: req.body.notificationId,
            });
            res.json(notification
                ? { success: true }
                : { success: false, message: "Notification not found" });
        },
    };
};

export const customerNotifications = handlers("user");
export const adminNotifications = handlers("admin");
