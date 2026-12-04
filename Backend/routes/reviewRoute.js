import express from "express";
import { listReviews, myReview, saveReview, removeReview } from "../controllers/reviewController.js";
import authUser from "../middleware/auth.js";
import validate from "../middleware/validate.js";
import { reviewListQuerySchema, productIdSchema, saveReviewSchema } from "../validation/schemas.js";

const reviewRouter = express.Router();

reviewRouter.get("/list", validate(reviewListQuerySchema, "query"), listReviews);
reviewRouter.post("/mine", authUser, validate(productIdSchema), myReview);
reviewRouter.post("/save", authUser, validate(saveReviewSchema), saveReview);
reviewRouter.post("/remove", authUser, validate(productIdSchema), removeReview);

export default reviewRouter;
