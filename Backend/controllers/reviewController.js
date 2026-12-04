import mongoose from "mongoose";
import reviewModel from "../models/reviewModel.js";
import productModel from "../models/productModel.js";
import orderModel from "../models/orderModel.js";
import userModel from "../models/userModel.js";
import { RETURN_REQUESTED, RETURNED } from "../utils/orderStatus.js";
import { escapeRegex } from "../utils/escapeRegex.js";

// Reviews can only come from customers who received the product

const PAGE_SIZE = 5;
const ADMIN_PAGE_SIZE = 10;

// Reviews shoppers see: the store can hide one
const SHOWN = { hidden: { $ne: true } };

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
        { $match: { productId: _id, ...SHOWN } },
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
        { $match: { productId: new mongoose.Types.ObjectId(productId), ...SHOWN } },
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
    ...(review.reply?.text ? { reply: { text: review.reply.text, at: review.reply.at } } : {}),
});

// The customer's own review, which also says if the store hid it
const forAuthor = (review) => ({ ...forShoppers(review), hidden: Boolean(review.hidden) });

// GET /api/review/list?productId=…&sort=newest|highest|lowest&page=1
const listReviews = async (req, res) => {
    try {
        const { productId, sort = "newest", page = 1 } = req.query;
        const filter = { productId, ...SHOWN };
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
        res.json({ success: true, canReview: Boolean(purchase), review: review ? forAuthor(review) : null });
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

        res.json({ success: true, message: before ? "Review updated" : "Thanks for your review!", review: forAuthor(review) });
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

// ---------- admin ----------


const SHOW_FILTERS = {
    all: {},
    visible: SHOWN,
    hidden: { hidden: true },
    // Unhappy customers, worth reading and answering first
    low: { rating: { $lte: 2 } },
    unanswered: { ...SHOWN, "reply.text": { $exists: false } },
};
const SHOW_NAMES = Object.keys(SHOW_FILTERS);

// Search the review's words, the customer's name and the product's name
const reviewSearch = async (q) => {
    const pattern = new RegExp(escapeRegex(q), "i");
    const products = await productModel.find({ name: pattern }, { _id: 1 }).limit(200);
    return {
        $or: [
            { title: pattern }, { comment: pattern }, { name: pattern },
            ...(products.length ? [{ productId: { $in: products.map((product) => product._id) } }] : []),
        ],
    };
};

// What the admin sees of a review: everything, with the product's name and picture
const forAdmin = (review) => {
    const product = review.productId && typeof review.productId === "object" && review.productId.name ? review.productId : null;
    return {
        ...forShoppers(review),
        hidden: Boolean(review.hidden),
        product: product
            ? { _id: product._id, name: product.name, image: product.image?.[0] }
            // A product that no longer exists populates as null; populated() still has its id
            : { _id: review.populated?.("productId") ?? review.productId, name: "Removed product" },
    };
};

// POST /api/review/admin/list { page, show, rating, q }
const adminListReviews = async (req, res) => {
    try {
        const { page, show, rating, q } = req.body;
        const scope = { ...(rating ? { rating } : {}) };
        const search = q ? await reviewSearch(q) : null;
        const within = (filter) => (search ? { $and: [filter, scope, search] } : { ...filter, ...scope });

        const query = within(SHOW_FILTERS[show]);
        const [reviews, total, counts] = await Promise.all([
            reviewModel.find(query).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * ADMIN_PAGE_SIZE).limit(ADMIN_PAGE_SIZE).populate("productId", "name image"),
            reviewModel.countDocuments(query),
            Promise.all(SHOW_NAMES.map((name) => reviewModel.countDocuments(within(SHOW_FILTERS[name])))),
        ]);
        res.json({
            success: true,
            reviews: reviews.map(forAdmin),
            total,
            page,
            pages: Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE)),
            counts: Object.fromEntries(SHOW_NAMES.map((name, index) => [name, counts[index]])),
        });
    } catch (error) {
        fail(res, error);
    }
};

// Hides a review from shoppers, or shows it again
const hideReview = async (req, res) => {
    try {
        const { id, hidden } = req.body;
        const review = await reviewModel.findByIdAndUpdate(id, { $set: { hidden } }, { returnDocument: "after" }).populate("productId", "name image");
        if (!review) {
            return res.json({ success: false, message: "Review not found" });
        }
        await refreshProductRating(String(review.productId?._id ?? review.productId));
        res.json({ success: true, message: hidden ? "Review hidden from shoppers" : "Review shown again", review: forAdmin(review) });
    } catch (error) {
        fail(res, error);
    }
};

// Adds or changes the store's public reply; an empty one removes it
const replyToReview = async (req, res) => {
    try {
        const { id, text } = req.body;
        const update = text ? { $set: { reply: { text, at: new Date() } } } : { $unset: { reply: "" } };
        const review = await reviewModel.findByIdAndUpdate(id, update, { returnDocument: "after" }).populate("productId", "name image");
        if (!review) {
            return res.json({ success: false, message: "Review not found" });
        }
        res.json({ success: true, message: text ? "Reply posted" : "Reply removed", review: forAdmin(review) });
    } catch (error) {
        fail(res, error);
    }
};

const adminRemoveReview = async (req, res) => {
    try {
        const review = await reviewModel.findByIdAndDelete(req.body.id);
        if (!review) {
            return res.json({ success: false, message: "Review not found" });
        }
        await refreshProductRating(String(review.productId));
        res.json({ success: true, message: "Review deleted" });
    } catch (error) {
        fail(res, error);
    }
};

export { listReviews, myReview, saveReview, removeReview, adminListReviews, hideReview, replyToReview, adminRemoveReview };
