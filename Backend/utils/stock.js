import productModel from "../models/productModel.js";

// Combines order lines by product and size, so the same size listed twice is checked
// against stock once, for the total quantity.
export const stockLines = (items) => {
    const lines = new Map();
    for (const item of items) {
        const key = `${item._id}|${item.size}`;
        const line = lines.get(key) || { productId: String(item._id), size: item.size, name: item.name, quantity: 0 };
        line.quantity += item.quantity;
        lines.set(key, line);
    }
    return [...lines.values()];
};

const putBack = (lines) =>
    Promise.all(
        lines.map((line) =>
            // A product deleted, or a size removed, since the order was placed is left alone
            productModel.updateOne(
                { _id: line.productId, "sizes.size": line.size },
                { $inc: { "sizes.$.stock": line.quantity } },
            ),
        ),
    );

// Takes the order's items out of stock. Each line is one conditional update (only if
// enough are left), so two customers can't both buy the last one. If a line can't be
// covered, the lines already taken are put back and nothing stays reserved.
// This isn't a transaction: for a moment, other shoppers may see the earlier lines as reduced.
export const reserveStock = async (items) => {
    const reserved = [];
    for (const line of stockLines(items)) {
        const result = await productModel.updateOne(
            { _id: line.productId, sizes: { $elemMatch: { size: line.size, stock: { $gte: line.quantity } } } },
            { $inc: { "sizes.$.stock": -line.quantity } },
        );
        if (result.modifiedCount !== 1) {
            await putBack(reserved);
            throw new Error(`Not enough stock left for ${line.name} in size ${line.size}`);
        }
        reserved.push(line);
    }
};

// Puts an order's items back in stock, e.g. when its payment fails
export const releaseStock = (items) => putBack(stockLines(items));
