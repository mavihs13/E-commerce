import crypto from "crypto";
import express from "express";
import { expireUnpaidOrders } from "../services/orderService.js";

// Scheduled jobs, for hosts where the server doesn't keep running between requests
// (such as Vercel). A scheduler (Vercel Cron, cron-job.org...) calls them with
// "Authorization: Bearer <CRON_SECRET>". Without CRON_SECRET they are switched off.
const cronRouter = express.Router();

const cronAuth = (req, res, next) => {
    const secret = process.env.CRON_SECRET;
    if (!secret) {
        return res.status(404).json({ success: false, message: "Not found" });
    }
    const expected = Buffer.from(`Bearer ${secret}`);
    const received = Buffer.from(String(req.headers.authorization || ""));
    if (expected.length !== received.length || !crypto.timingSafeEqual(expected, received)) {
        return res.status(401).json({ success: false, message: "Not authorized" });
    }
    next();
};

// Removes online orders left unpaid for 30 minutes and returns their stock
cronRouter.all("/expire-orders", cronAuth, async (req, res) => {
    try {
        res.json({ success: true, ...(await expireUnpaidOrders()) });
    } catch (error) {
        console.log(error);
        res.status(500).json({ success: false, message: error.message });
    }
});

export default cronRouter;
