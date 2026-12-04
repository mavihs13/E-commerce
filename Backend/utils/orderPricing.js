import mongoose from "mongoose";
import productModel from "../models/productModel.js";
import { checkCoupon, roundMoney } from "./coupons.js";

export const deliveryCharge = 10;

// Prices the cart from product records, so the browser can't change what an order costs.
// requestedItems come from the client; only _id, size and quantity are used from them.
// Stock is checked here to give a clear message; reserveStock (utils/stock.js) is what
// actually guarantees it, since another order can take the stock in the meantime.
export const priceItems = (requestedItems, productsById) => {
    if (!Array.isArray(requestedItems) || requestedItems.length === 0) {
        throw new Error("Your cart is empty");
    }

    let subtotal = 0;
    const wanted = new Map();
    const items = requestedItems.map((requested) => {
        const product = productsById.get(String(requested?._id));
        if (!product) {
            throw new Error("A product in your cart is no longer available");
        }

        const quantity = Number(requested.quantity);
        if (!Number.isInteger(quantity) || quantity < 1) {
            throw new Error(`Invalid quantity for ${product.name}`);
        }
        const size = product.sizes.find((entry) => entry.size === requested.size);
        if (!size) {
            throw new Error(`Size ${requested.size} is not available for ${product.name}`);
        }

        const key = `${product._id}|${size.size}`;
        const total = (wanted.get(key) || 0) + quantity;
        wanted.set(key, total);
        if (size.stock === 0) {
            throw new Error(`${product.name} in size ${size.size} is sold out`);
        }
        if (total > size.stock) {
            throw new Error(`Only ${size.stock} left of ${product.name} in size ${size.size}`);
        }

        subtotal += product.price * quantity;
        // The order keeps a copy of the product as it was, without the live stock counts
        // eslint-disable-next-line no-unused-vars
        const { sizes, ...snapshot } = product.toObject();
        return { ...snapshot, size: size.size, quantity };
    });

    subtotal = roundMoney(subtotal);
    return { items, subtotal, discount: 0, amount: roundMoney(subtotal + deliveryCharge) };
};

// Prices the cart from the database. With a coupon code, the code is checked for this
// customer and its discount taken off; an invalid code throws with the reason.
export const buildOrderItems = async (requestedItems, { couponCode, userId } = {}) => {
    if (!Array.isArray(requestedItems) || requestedItems.length === 0) {
        throw new Error("Your cart is empty");
    }

    const ids = [...new Set(requestedItems.map((item) => String(item?._id)))];
    if (!ids.every((id) => mongoose.isValidObjectId(id))) {
        throw new Error("Invalid product in cart");
    }

    const products = await productModel.find({ _id: { $in: ids } });
    const productsById = new Map(products.map((product) => [String(product._id), product]));

    const priced = priceItems(requestedItems, productsById);
    if (!couponCode) return priced;

    const { coupon, discount } = await checkCoupon(couponCode, { userId, subtotal: priced.subtotal });
    return { ...priced, coupon, discount, amount: roundMoney(priced.subtotal - discount + deliveryCharge) };
};
