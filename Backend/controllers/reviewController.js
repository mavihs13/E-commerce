import mongoose from "mongoose";
import reviewModel from "../models/reviewModel.js";
import productModel from "../models/productModel.js";
import orderModel from "../models/orderModel.js";
import userModel from "../models/userModel.js";
import { RETURN_REQUESTED, RETURNED } from "../utils/orderStatus.js";

// Reviews can only come from customers who received the product

const PAGE_SIZE = 5;

const SORTS = {
    newest: { createdAt: -1, _id: -1 },
    highest: { rating: -1, createdAt: -1, _id: -1 },
    lowest: { rating: 1, createdAt: -1, _id: -1 },
};

// Orders whose items reached the customer
const RECEIVED = ["Delivered", RETURN_REQUESTED, RETURNED];

const fail = (res, error) => {
    console.log(error);
    res.json({ success: false, message: error.message });
};

// "Asha Verma" -> "Asha V."
export const displayName = (name) => {
    const [first, ...rest] = String(name || "Customer").trim().split(/\s+/);
    const last = rest.at(-1);
    return last ? `${first} ${last[0].toUpperCase()}.` : first;
};

// The customer's latest order of this product that reached them, or null.
// Older orders store the product id as a string, newer ones as an ObjectId.
const findPurchase = (userId, productId) =>
    orderModel
        .findOne(
            { userId, status: { $in: RECEIVED }, "items._id": { $in: [new mongoose.Types.ObjectId(productId), productId] } },
            { items: 1 },
        )
        .sort({ date: -1 });

// Works out the product's average rating and review count again
export const refreshProductRating = async (productId) => {
    const _id = new mongoose.Types.ObjectId(productId);
    const [stats] = await reviewModel.aggregate([
        { $match: { productId: _id } },
        { $group: { _id: null, average: { $avg: "$rating" }, count: { $sum: 1 } } },
    ]);
    await productModel.updateOne(
        { _id },
        { $set: { ratingAvg: stats ? Math.round(stats.average * 10) / 10 : 0, ratingCount: stats?.count ?? 0 } },
    );
};

// How many reviews gave each star rating, and how the size felt
const summarise = async (productId) => {
    const [result] = await reviewModel.aggregate([
        { $match: { productId: new mongoose.Types.ObjectId(productId) } },
        {
            $facet: {
                stars: [{ $group: { _id: "$rating", count: { $sum: 1 } } }],
                fit: [{ $match: { fit: { $exists: true } } }, { $group: { _id: "$fit", count: { $sum: 1 } } }],
            },
        },
    ]);
    const stars = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    result.stars.forEach(({ _id, count }) => { stars[_id] = count; });
    const fit = { small: 0, true: 0, large: 0 };
    result.fit.forEach(({ _id, count }) => { fit[_id] = count; });

    const count = Object.values(stars).reduce((sum, value) => sum + value, 0);
    const total = Object.entries(stars).reduce((sum, [rating, value]) => sum + rating * value, 0);
    return { average: count ? Math.round((total / count) * 10) / 10 : 0, count, stars, fit };
};

// What shoppers see of a review
const forShoppers = (review) => ({
    _id: review._id,
    name: review.name,
    rating: review.rating,
    title: review.title,
    comment: review.comment,
    fit: review.fit,
    size: review.size,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
});

// GET /api/review/list?productId=…&sort=newest|highest|lowest&page=1
const listReviews = async (req, res) => {
    try {
        const { productId, sort = "newest", page = 1 } = req.query;
        const filter = { productId };
        const [reviews, summary] = await Promise.all([
            reviewModel.find(filter).sort(SORTS[sort]).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE),
            summarise(productId),
        ]);
        res.json({
            success: true,
            reviews: reviews.map(forShoppers),
            summary,
            page,
            pages: Math.max(1, Math.ceil(summary.count / PAGE_SIZE)),
        });
    } catch (error) {
        fail(res, error);
    }
};

// Whether the logged-in customer can review this product, and their review if they wrote one
const myReview = async (req, res) => {
    try {
        const { productId } = req.body;
        const [review, purchase] = await Promise.all([
            reviewModel.findOne({ productId, userId: req.userId }),
            findPurchase(req.userId, productId),
        ]);
        res.json({ success: true, canReview: Boolean(purchase), review: review ? forShoppers(review) : null });
    } catch (error) {
        fail(res, error);
    }
};

// Adds the customer's review, or updates it if they already wrote one
const saveReview = async (req, res) => {
    try {
        const { productId, rating, title, comment, fit } = req.body;
        const [product, purchase] = await Promise.all([
            productModel.exists({ _id: productId }),
            findPurchase(req.userId, productId),
        ]);
        if (!product) {
            return res.json({ success: false, message: "This product is no longer available" });
        }
        if (!purchase) {
            return res.json({ success: false, message: "You can review this product once your order of it has been delivered" });
        }

        const user = await userModel.findById(req.userId, { name: 1 });
        const size = purchase.items.find((item) => String(item._id) === productId)?.size;
        const unset = {};
        if (!title) unset.title = "";
        if (!fit) unset.fit = "";

        const before = await reviewModel.exists({ productId, userId: req.userId });
        const review = await reviewModel.findOneAndUpdate(
            { productId, userId: req.userId },
            {
                $set: { rating, comment, name: displayName(user?.name), size, ...(title ? { title } : {}), ...(fit ? { fit } : {}) },
                ...(Object.keys(unset).length ? { $unset: unset } : {}),
            },
            { upsert: true, returnDocument: "after", runValidators: true },
        );
        await refreshProductRating(productId);

        res.json({ success: true, message: before ? "Review updated" : "Thanks for your review!", review: forShoppers(review) });
    } catch (error) {
        fail(res, error);
    }
};

const removeReview = async (req, res) => {
    try {
        const { productId } = req.body;
        const removed = await reviewModel.findOneAndDelete({ productId, userId: req.userId });
        if (!removed) {
            return res.json({ success: false, message: "You haven't reviewed this product" });
        }
        await refreshProductRating(productId);
        res.json({ success: true, message: "Review deleted" });
    } catch (error) {
        fail(res, error);
    }
};

export { listReviews, myReview, saveReview, removeReview };
