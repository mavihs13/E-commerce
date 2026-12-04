import userModel from "../models/userModel.js";
import productModel from "../models/productModel.js";

// Returns why `quantity` of this product and size can't go in the cart, or null if it can
const stockProblem = async (itemId, size, quantity) => {
    const product = await productModel.findById(itemId, { name: 1, sizes: 1 });
    if (!product) return "This product is no longer available";
    const entry = product.sizes.find((item) => item.size === size);
    if (!entry) return `Size ${size} is not available for ${product.name}`;
    if (quantity > entry.stock) {
        return entry.stock === 0
            ? `${product.name} in size ${size} is sold out`
            : `Only ${entry.stock} left of ${product.name} in size ${size}`;
    }
    return null;
};

// Add product to user cart
const addToCart = async (req, res) => {
    try {
        const { itemId, size } = req.body;
        const userId = req.userId;

        const userData = await userModel.findById(userId);
        let cartData = userData.cartData;

        const problem = await stockProblem(itemId, size, (cartData[itemId]?.[size] || 0) + 1);
        if (problem) {
            return res.json({ success: false, message: problem });
        }

        if (cartData[itemId]) {
            if (cartData[itemId][size]) {
                cartData[itemId][size] += 1;
            } else {
                cartData[itemId][size] = 1;
            }
        } else {
            cartData[itemId] = {};
            cartData[itemId][size] = 1;
        }

        await userModel.findByIdAndUpdate(userId, { cartData });

        res.json({
            success: true,
            message: "Product added to cart successfully",
        });
    } catch (error) {
        console.log(error);
        res.json({
            success: false,
            message: error.message,
        });
    }
};

// Update user cart
const updateCart = async (req, res) => {
    try {
        const { itemId, size, quantity } = req.body;
        const userId = req.userId;

        // Removing an item (quantity 0) is always allowed, even for a deleted product
        if (quantity > 0) {
            const problem = await stockProblem(itemId, size, quantity);
            if (problem) {
                return res.json({ success: false, message: problem });
            }
        }

        const userData = await userModel.findById(userId);
        let cartData = userData.cartData;

        cartData[itemId] = cartData[itemId] || {};
        cartData[itemId][size] = quantity;

        await userModel.findByIdAndUpdate(userId, { cartData });

        res.json({
            success: true,
            message: "Cart Updated",
        });
    } catch (error) {
        console.log(error);
        res.json({
            success: false,
            message: error.message,
        });
    }
};

// Get user cart
const getUserCart = async (req, res) => {
    try {
        const userId = req.userId;

        const userData = await userModel.findById(userId);

        res.json({
            success: true,
            cartData: userData.cartData,
        });
    } catch (error) {
        console.log(error);
        res.json({
            success: false,
            message: error.message,
        });
    }
};

// Adds a cart built before logging in to the saved cart and returns the result.
// Quantities of the same product and size are added together, up to the stock left.
// Products or sizes that no longer exist are dropped.
const mergeCart = async (req, res) => {
    try {
        // Ids are matched in lower case, as the database writes them
        const guestCart = Object.fromEntries(
            Object.entries(req.body.cartData).map(([id, sizes]) => [id.toLowerCase(), sizes]),
        );
        const user = await userModel.findById(req.userId, { cartData: 1 });
        const cartData = user.cartData || {};

        const products = await productModel.find({ _id: { $in: Object.keys(guestCart) } }, { name: 1, sizes: 1 });
        const notes = [];

        for (const product of products) {
            const id = String(product._id);
            for (const [size, quantity] of Object.entries(guestCart[id])) {
                if (quantity <= 0) continue;
                const stock = product.sizes.find((entry) => entry.size === size)?.stock ?? 0;
                const saved = cartData[id]?.[size] || 0;
                const merged = Math.min(saved + quantity, stock);
                if (merged < saved + quantity) {
                    notes.push(stock === 0
                        ? `${product.name} in size ${size} is sold out`
                        : `Only ${stock} left of ${product.name} in size ${size}`);
                }
                if (merged > saved) {
                    cartData[id] = { ...cartData[id], [size]: merged };
                }
            }
        }

        await userModel.findByIdAndUpdate(req.userId, { cartData });
        res.json({ success: true, cartData, notes });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: error.message });
    }
};

export { addToCart, updateCart, getUserCart, mergeCart };