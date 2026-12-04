import couponModel from "../models/couponModel.js";
import orderModel from "../models/orderModel.js";
import { CANCELLED } from "./orderStatus.js";

// Discount codes. Checked on the server when pricing an order, never in the browser.

const money = (amount) => `₹${Number(amount).toLocaleString("en-IN")}`;

export const roundMoney = (amount) => Math.round(amount * 100) / 100;

export const normaliseCode = (code) => String(code ?? "").trim().toUpperCase();

// How much a coupon takes off the items' subtotal. Never more than the subtotal.
export const couponDiscount = (coupon, subtotal) => {
    let discount = coupon.type === "percent" ? (subtotal * coupon.value) / 100 : coupon.value;
    if (coupon.type === "percent" && coupon.maxDiscount) discount = Math.min(discount, coupon.maxDiscount);
    return roundMoney(Math.min(discount, subtotal));
};

// Why a coupon can't be used on this subtotal, or null if it can.
// Only the checks that are the same for every customer.
export const couponProblem = (coupon, subtotal, now = new Date()) => {
    if (!coupon || !coupon.active) return "This code isn't valid";
    if (coupon.expiresAt && coupon.expiresAt < now) return "This code has expired";
    if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) return "This code has been fully used";
    if (subtotal < (coupon.minOrder || 0)) {
        return `This code needs an order of ${money(coupon.minOrder)} or more. Add ${money(roundMoney(coupon.minOrder - subtotal))} more to use it.`;
    }
    return null;
};

// Finds a code and checks the customer can use it on this subtotal. Throws an error
// with a message for the customer when they can't.
export const checkCoupon = async (code, { userId, subtotal, now = new Date() }) => {
    const coupon = await couponModel.findOne({ code: normaliseCode(code) });
    const problem = couponProblem(coupon, subtotal, now);
    if (problem) throw new Error(problem);

    if (userId && coupon.perUserLimit) {
        // Cancelled orders give the use back
        const used = await orderModel.countDocuments({ userId, couponCode: coupon.code, status: { $ne: CANCELLED } });
        if (used >= coupon.perUserLimit) {
            throw new Error(coupon.perUserLimit === 1 ? "You've already used this code" : `You can use this code on ${coupon.perUserLimit} orders, and you already have`);
        }
    }
    return { coupon, discount: couponDiscount(coupon, subtotal) };
};

// Counts one use of a coupon for a new order. If its last use was taken by another
// order in the meantime, throws.
export const claimCoupon = async (coupon) => {
    const filter = { _id: coupon._id, active: true };
    if (coupon.usageLimit) filter.$expr = { $lt: ["$usedCount", "$usageLimit"] };
    const claimed = await couponModel.findOneAndUpdate(filter, { $inc: { usedCount: 1 } });
    if (!claimed) throw new Error("This code has been fully used");
};

// Gives a use back when an order with a code is cancelled, or removed because it wasn't paid
export const releaseCoupon = async (order) => {
    if (!order?.couponCode) return;
    await couponModel.updateOne({ code: order.couponCode, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } });
};

// What customers see of a coupon
export const publicCoupon = (coupon) => ({
    code: coupon.code,
    description: coupon.description,
    type: coupon.type,
    value: coupon.value,
    minOrder: coupon.minOrder || 0,
    maxDiscount: coupon.maxDiscount,
    expiresAt: coupon.expiresAt,
});
