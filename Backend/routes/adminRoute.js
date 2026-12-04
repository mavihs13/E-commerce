import express from "express";
import { getStats, getAttention } from "../controllers/adminController.js";
import adminAuth from "../middleware/adminAuth.js";
import validate from "../middleware/validate.js";
import { statsSchema } from "../validation/schemas.js";

// The admin dashboard
const adminRouter = express.Router();

adminRouter.post("/stats", adminAuth, validate(statsSchema), getStats);
adminRouter.post("/attention", adminAuth, getAttention);

export default adminRouter;
