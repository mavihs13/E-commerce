import couponModel from "../models/couponModel.js";
import { buildOrderItems, deliveryCharge } from "../utils/orderPricing.js";
import { publicCoupon } from "../utils/coupons.js";

const fail = (res, error) => {
    console.log(error);
    res.json({ success: false, message: error.message });
};

// ---------- customers ----------

// Checks a code against the customer's cart and returns the prices with it applied.
// The order is priced again, with the same checks, when it's placed.
const applyCoupon = async (req, res) => {
    try {
        const { code, items } = req.body;
        const { subtotal, discount, amount, coupon } = await buildOrderItems(items, { couponCode: code, userId: req.userId });
        res.json({
            success: true,
            message: `Code ${coupon.code} applied`,
            coupon: publicCoupon(coupon),
            subtotal,
            discount,
            delivery: deliveryCharge,
            total: amount,
        });
    } catch (error) {
        fail(res, error);
    }
};

// Codes the store advertises in the cart: active, not expired and not used up
const listOffers = async (req, res) => {
    try {
        const coupons = await couponModel
            .find({
                public: true,
                active: true,
                $and: [
                    { $or: [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gt: new Date() } }] },
                    { $or: [{ usageLimit: { $exists: false } }, { usageLimit: null }, { $expr: { $lt: ["$usedCount", "$usageLimit"] } }] },
                ],
            })
            .sort({ minOrder: 1, createdAt: -1 })
            .limit(10);
        res.json({ success: true, offers: coupons.map(publicCoupon) });
    } catch (error) {
        fail(res, error);
    }
};

// ---------- admin ----------

const listCoupons = async (req, res) => {
    try {
        const coupons = await couponModel.find({}).sort({ createdAt: -1 });
        res.json({ success: true, coupons });
    } catch (error) {
        fail(res, error);
    }
};

const addCoupon = async (req, res) => {
    try {
        if (await couponModel.exists({ code: req.body.code })) {
            return res.json({ success: false, message: `There is already a code ${req.body.code}` });
        }
        const coupon = await couponModel.create(req.body);
        res.json({ success: true, message: `Code ${coupon.code} created`, coupon });
    } catch (error) {
        fail(res, error);
    }
};

// Turns a code on or off. Orders that already used it keep their discount.
const updateCoupon = async (req, res) => {
    try {
        const { id, active } = req.body;
        const coupon = await couponModel.findByIdAndUpdate(id, { $set: { active } }, { returnDocument: "after" });
        if (!coupon) {
            return res.json({ success: false, message: "Code not found" });
        }
        res.json({ success: true, message: `Code ${coupon.code} ${active ? "turned on" : "turned off"}`, coupon });
    } catch (error) {
        fail(res, error);
    }
};

const removeCoupon = async (req, res) => {
    try {
        const coupon = await couponModel.findByIdAndDelete(req.body.id);
        if (!coupon) {
            return res.json({ success: false, message: "Code not found" });
        }
        res.json({ success: true, message: `Code ${coupon.code} deleted` });
    } catch (error) {
        fail(res, error);
    }
};

export { applyCoupon, listOffers, listCoupons, addCoupon, updateCoupon, removeCoupon };
