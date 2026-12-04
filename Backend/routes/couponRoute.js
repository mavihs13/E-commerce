import express from "express";
import { applyCoupon, listOffers, listCoupons, addCoupon, updateCoupon, editCoupon, removeCoupon } from "../controllers/couponController.js";
import authUser from "../middleware/auth.js";
import adminAuth from "../middleware/adminAuth.js";
import validate from "../middleware/validate.js";
import { couponLimiter } from "../middleware/rateLimits.js";
import { applyCouponSchema, addCouponSchema, updateCouponSchema, editCouponSchema, couponIdSchema } from "../validation/schemas.js";

const couponRouter = express.Router();

// Customers
couponRouter.get("/offers", listOffers);
couponRouter.post("/apply", authUser, couponLimiter, validate(applyCouponSchema), applyCoupon);

// Admin
couponRouter.post("/list", adminAuth, listCoupons);
couponRouter.post("/add", adminAuth, validate(addCouponSchema), addCoupon);
couponRouter.post("/update", adminAuth, validate(updateCouponSchema), updateCoupon);
couponRouter.post("/edit", adminAuth, validate(editCouponSchema), editCoupon);
couponRouter.post("/remove", adminAuth, validate(couponIdSchema), removeCoupon);

export default couponRouter;
