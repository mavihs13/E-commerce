import orderModel from "../models/orderModel.js";
import userModel from "../models/userModel.js";
import { buildOrderItems } from "../utils/orderPricing.js";
import { reserveStock, releaseStock } from "../utils/stock.js";
import { checkGatewayPayment, refundPayment, errorMessage } from "../utils/payments.js";
import { notifyCustomer } from "../utils/orderEmails.js";
import { notifyAdmin } from "./notificationService.js";
import { historyEntry, UNPAID_ORDER_LIFETIME } from "../utils/orderStatus.js";
import { claimCoupon, releaseCoupon } from "../utils/coupons.js";

// Order changes shared by checkout, the admin panel, payment webhooks and the cleanup job.
// Each change that must happen only once (marking paid, cancelling, refunding) is a
// conditional update, so two requests arriving together can't both do it.

// Prices the cart from the database (with the coupon, if any), takes the items out of
// stock, counts the coupon use and saves the order. If a step fails, the earlier ones
// are undone.
export const createOrder = async ({ userId, items, address, paymentMethod, couponCode }) => {
    const { items: orderItems, subtotal, discount, amount, coupon } = await buildOrderItems(items, { couponCode, userId });
    await reserveStock(orderItems);
    if (coupon) {
        try {
            await claimCoupon(coupon);
        } catch (error) {
            await releaseStock(orderItems);
            throw error;
        }
    }
    try {
        return await orderModel.create({
            userId,
            items: orderItems,
            subtotal,
            ...(coupon ? { couponCode: coupon.code, discount } : {}),
            amount,
            address,
            paymentMethod,
            payment: false,
            date: Date.now(),
            statusHistory: [historyEntry("Order Placed")],
        });
    } catch (error) {
        await releaseStock(orderItems);
        if (coupon) await releaseCoupon({ couponCode: coupon.code });
        throw error;
    }
};

// Marks an online order paid, empties the customer's cart and sends the confirmation.
// Safe to call more than once (the redirect back and the webhook usually both do):
// only the first call does anything. refs are payment references to keep for refunds.
export const markPaid = async (orderId, refs = {}) => {
    const order = await orderModel.findOneAndUpdate(
        { _id: orderId, payment: false },
        { $set: { payment: true, paidAt: new Date(), ...refs } },
        { returnDocument: "after" },
    );
    if (!order) {
        // Already paid: still keep references the first call didn't have
        if (Object.keys(refs).length > 0) {
            await orderModel.updateOne({ _id: orderId, payment: true }, { $set: refs });
        }
        return null;
    }
    await userModel.findByIdAndUpdate(order.userId, { cartData: {} });
    await notifyCustomer(order, "placed");
    await notifyAdmin({
        type: "order",
        event: "new_order",
        title: `New order ${String(order._id).slice(-8).toUpperCase()}`,
        message: `A ${order.paymentMethod} order needs processing.`,
        link: "/orders",
    });
    return order;
};

// Removes an unpaid online order and puts its items back in stock.
// Only the call that actually deletes the order releases the stock.
export const cancelUnpaidOrder = async (orderId) => {
    const order = await orderModel.findOneAndDelete({ _id: orderId, payment: false, paymentMethod: { $ne: "COD" } });
    if (order) {
        await releaseStock(order.items);
        await releaseCoupon(order);
    }
    return Boolean(order);
};

// Settles an unpaid online order the customer has left: kept if the payment service says
// it was paid, removed otherwise. Returns "paid" or "removed".
export const settleUnpaidOrder = async (order) => {
    const { paid, refs } = await checkGatewayPayment(order);
    if (paid) {
        await markPaid(order._id, refs);
        return "paid";
    }
    await cancelUnpaidOrder(order._id);
    return "removed";
};

// Removes online orders left unpaid for longer than UNPAID_ORDER_LIFETIME and returns
// their stock. Run on a timer by Server.js, or through /api/cron/expire-orders.
export const expireUnpaidOrders = async ({ now = Date.now(), limit = 50 } = {}) => {
    const stale = await orderModel
        .find({ payment: false, paymentMethod: { $ne: "COD" }, date: { $lt: now - UNPAID_ORDER_LIFETIME } })
        .sort({ date: 1 })
        .limit(limit);

    const result = { checked: stale.length, removed: 0, paid: 0, failed: 0 };
    for (const order of stale) {
        try {
            result[await settleUnpaidOrder(order)] += 1;
        } catch (error) {
            // Left for the next run, e.g. when the payment service can't be reached
            result.failed += 1;
            console.log(`Could not settle unpaid order ${order._id}:`, errorMessage(error));
        }
    }
    return result;
};

const refundMethod = (order) => (order.paymentMethod === "COD" ? "manual" : order.paymentMethod.toLowerCase());

// Sends the customer's money back for a cancelled or returned order that was paid.
// Cash on delivery refunds are recorded as "manual": the shop pays them back itself and
// marks them done in the admin panel. A refund the payment service refuses is saved as
// "failed" with the reason, for the admin to retry.
export const refundOrder = async (order) => {
    const refund = { method: refundMethod(order), amount: order.amount, requestedAt: new Date() };
    if (refund.method === "manual") {
        return orderModel.findByIdAndUpdate(order._id, { $set: { refund: { ...refund, status: "pending" } } }, { returnDocument: "after" });
    }
    return sendGatewayRefund(order, refund);
};

const sendGatewayRefund = async (order, refund) => {
    try {
        const result = await refundPayment(order);
        const processed = result.status === "processed";
        const updated = await orderModel.findByIdAndUpdate(
            order._id,
            {
                $set: {
                    ...result.refs,
                    refund: { ...refund, status: result.status, gatewayRefundId: result.id, ...(processed ? { processedAt: new Date() } : {}) },
                },
            },
            { returnDocument: "after" },
        );
        return updated;
    } catch (error) {
        console.log(`Refund for order ${order._id} failed:`, error);
        const updated = await orderModel.findByIdAndUpdate(
            order._id,
            { $set: { refund: { ...refund, status: "failed", error: errorMessage(error) } } },
            { returnDocument: "after" },
        );
        if (updated) {
            await notifyAdmin({
                type: "order",
                event: "refund_failed",
                title: `Refund failed for order ${String(order._id).slice(-8).toUpperCase()}`,
                message: errorMessage(error),
                link: "/returns",
            });
        }
        return updated;
    }
};

// Tries a failed refund again. Returns the updated order, or null if it isn't a failed refund
// (for example because another request is already retrying it).
export const retryRefund = async (orderId) => {
    const order = await orderModel.findOneAndUpdate(
        { _id: orderId, "refund.status": "failed" },
        { $set: { "refund.status": "pending" }, $unset: { "refund.error": 1 } },
        { returnDocument: "after" },
    );
    if (!order) return null;
    const updated = await sendGatewayRefund(order, {
        method: order.refund.method,
        amount: order.refund.amount,
        requestedAt: new Date(),
    });
    if (updated.refund.status === "processed") await notifyCustomer(updated, "refunded");
    return updated;
};

// Marks a refund done, once, and tells the customer. filter picks the order.
export const markRefundProcessed = async (filter) => {
    const order = await orderModel.findOneAndUpdate(
        { ...filter, "refund.status": { $in: ["pending", "failed"] } },
        { $set: { "refund.status": "processed", "refund.processedAt": new Date() }, $unset: { "refund.error": 1 } },
        { returnDocument: "after" },
    );
    if (order) await notifyCustomer(order, "refunded");
    return order;
};

export const markRefundFailed = async (filter, error) => {
    const order = await orderModel.findOneAndUpdate(
        { ...filter, "refund.status": "pending" },
        { $set: { "refund.status": "failed", "refund.error": error } },
        { returnDocument: "after" },
    );
    if (order) {
        await notifyAdmin({
            type: "order",
            event: "refund_failed",
            title: `Refund failed for order ${String(order._id).slice(-8).toUpperCase()}`,
            message: String(error),
            link: "/returns",
        });
    }
    return order;
};
