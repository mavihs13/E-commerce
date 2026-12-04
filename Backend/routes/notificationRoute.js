import express from "express";
import { customerNotifications, adminNotifications } from "../controllers/notificationController.js";
import authUser from "../middleware/auth.js";
import adminAuth from "../middleware/adminAuth.js";
import validate from "../middleware/validate.js";
import { notificationIdSchema, notificationListSchema } from "../validation/schemas.js";

const router = express.Router();
const addRoutes = (base, auth, handlers) => {
    router.post(`${base}/list`, auth, validate(notificationListSchema), handlers.list);
    router.post(`${base}/unread`, auth, handlers.unread);
    router.post(`${base}/read`, auth, validate(notificationIdSchema), handlers.read);
    router.post(`${base}/read-all`, auth, handlers.readAll);
    router.post(`${base}/remove`, auth, validate(notificationIdSchema), handlers.remove);
};

addRoutes("/notification", authUser, customerNotifications);
addRoutes("/admin-notification", adminAuth, adminNotifications);

export default router;
