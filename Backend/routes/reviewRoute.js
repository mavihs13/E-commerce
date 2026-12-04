import express from "express";
import {
    listReviews, myReview, saveReview, removeReview,
    adminListReviews, hideReview, replyToReview, adminRemoveReview,
} from "../controllers/reviewController.js";
import authUser from "../middleware/auth.js";
import adminAuth from "../middleware/adminAuth.js";
import validate from "../middleware/validate.js";
import { reviewLimiter } from "../middleware/rateLimits.js";
import {
    reviewListQuerySchema, productIdSchema, saveReviewSchema,
    adminReviewListSchema, reviewIdSchema, hideReviewSchema, replyReviewSchema,
} from "../validation/schemas.js";

const reviewRouter = express.Router();

reviewRouter.get("/list", validate(reviewListQuerySchema, "query"), listReviews);
reviewRouter.post("/mine", authUser, validate(productIdSchema), myReview);
reviewRouter.post("/save", authUser, reviewLimiter, validate(saveReviewSchema), saveReview);
reviewRouter.post("/remove", authUser, validate(productIdSchema), removeReview);

// Admin: read, hide, answer and delete reviews
reviewRouter.post("/admin/list", adminAuth, validate(adminReviewListSchema), adminListReviews);
reviewRouter.post("/admin/hide", adminAuth, validate(hideReviewSchema), hideReview);
reviewRouter.post("/admin/reply", adminAuth, validate(replyReviewSchema), replyToReview);
reviewRouter.post("/admin/remove", adminAuth, validate(reviewIdSchema), adminRemoveReview);

export default reviewRouter;
