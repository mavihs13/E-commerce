import mongoose from "mongoose";
import productModel from "../models/productModel.js";

export const deliveryCharge = 10;

// Prices the cart from product records, so the browser can't change what an order costs.
// requestedItems come from the client; only _id, size and quantity are used from them.
export const priceItems = (requestedItems, productsById) => {
    if (!Array.isArray(requestedItems) || requestedItems.length === 0) {
        throw new Error("Your cart is empty");
    }

    let subtotal = 0;
    const items = requestedItems.map((requested) => {
        const product = productsById.get(String(requested?._id));
        if (!product) {
            throw new Error("A product in your cart is no longer available");
        }

        const quantity = Number(requested.quantity);
        if (!Number.isInteger(quantity) || quantity < 1) {
            throw new Error(`Invalid quantity for ${product.name}`);
        }
        if (!product.sizes.includes(requested.size)) {
            throw new Error(`Size ${requested.size} is not available for ${product.name}`);
        }

        subtotal += product.price * quantity;
        return { ...product.toObject(), size: requested.size, quantity };
    });

    return { items, amount: subtotal + deliveryCharge };
};

export const buildOrderItems = async (requestedItems) => {
    if (!Array.isArray(requestedItems) || requestedItems.length === 0) {
        throw new Error("Your cart is empty");
    }

    const ids = [...new Set(requestedItems.map((item) => String(item?._id)))];
    if (!ids.every((id) => mongoose.isValidObjectId(id))) {
        throw new Error("Invalid product in cart");
    }

    const products = await productModel.find({ _id: { $in: ids } });
    const productsById = new Map(products.map((product) => [String(product._id), product]));

    return priceItems(requestedItems, productsById);
};
