import userModel from "../models/userModel.js";
import productModel from "../models/productModel.js";

// The signed-in customer's profile, address book and wishlist

const MAX_ADDRESSES = 10;
const MAX_WISHLIST = 200;

const fail = (res, error) => {
    console.log(error);
    res.json({ success: false, message: error.message });
};

const getProfile = async (req, res) => {
    try {
        const user = await userModel.findById(req.userId, { name: 1, email: 1, emailVerified: 1, addresses: 1, wishlist: 1 });
        res.json({
            success: true,
            profile: {
                name: user.name,
                email: user.email,
                // Accounts from before v2 have no value and count as verified
                emailVerified: user.emailVerified !== false,
                addresses: user.addresses,
                wishlist: user.wishlist,
            },
        });
    } catch (error) {
        fail(res, error);
    }
};

const updateProfile = async (req, res) => {
    try {
        await userModel.findByIdAndUpdate(req.userId, { name: req.body.name });
        res.json({ success: true, message: "Profile saved" });
    } catch (error) {
        fail(res, error);
    }
};

// ---------- addresses ----------
// Each answer includes the whole address book, so the store can show it as it now is.

const addAddress = async (req, res) => {
    try {
        // Only adds while the book has room, so two requests at once can't pass the limit
        const user = await userModel.findOneAndUpdate(
            { _id: req.userId, [`addresses.${MAX_ADDRESSES - 1}`]: { $exists: false } },
            { $push: { addresses: req.body.address } },
            { returnDocument: "after", projection: { addresses: 1 } },
        );
        if (!user) {
            return res.json({ success: false, message: `You can save up to ${MAX_ADDRESSES} addresses. Remove one first.` });
        }
        res.json({ success: true, message: "Address saved", addresses: user.addresses });
    } catch (error) {
        fail(res, error);
    }
};

const updateAddress = async (req, res) => {
    try {
        const { id, address } = req.body;
        const user = await userModel.findOneAndUpdate(
            { _id: req.userId, "addresses._id": id },
            { $set: { "addresses.$": { ...address, _id: id } } },
            { returnDocument: "after", projection: { addresses: 1 } },
        );
        if (!user) {
            return res.json({ success: false, message: "Address not found" });
        }
        res.json({ success: true, message: "Address saved", addresses: user.addresses });
    } catch (error) {
        fail(res, error);
    }
};

const removeAddress = async (req, res) => {
    try {
        const user = await userModel.findByIdAndUpdate(
            req.userId,
            { $pull: { addresses: { _id: req.body.id } } },
            { returnDocument: "after", projection: { addresses: 1 } },
        );
        res.json({ success: true, message: "Address removed", addresses: user.addresses });
    } catch (error) {
        fail(res, error);
    }
};

// The default address is the first one; this moves the chosen one to the front
const setDefaultAddress = async (req, res) => {
    try {
        const user = await userModel.findById(req.userId, { addresses: 1 });
        const chosen = user.addresses.id(req.body.id);
        if (!chosen) {
            return res.json({ success: false, message: "Address not found" });
        }
        user.addresses = [chosen, ...user.addresses.filter((address) => !address._id.equals(chosen._id))];
        await user.save();
        res.json({ success: true, message: "Default address changed", addresses: user.addresses });
    } catch (error) {
        fail(res, error);
    }
};

// ---------- wishlist ----------

const addToWishlist = async (req, res) => {
    try {
        const { productId } = req.body;
        if (!(await productModel.exists({ _id: productId }))) {
            return res.json({ success: false, message: "This product is no longer available" });
        }
        const user = await userModel.findOneAndUpdate(
            { _id: req.userId, [`wishlist.${MAX_WISHLIST - 1}`]: { $exists: false } },
            { $addToSet: { wishlist: productId } },
            { returnDocument: "after", projection: { wishlist: 1 } },
        );
        if (!user) {
            return res.json({ success: false, message: `Your wishlist is full (${MAX_WISHLIST} items). Remove something first.` });
        }
        res.json({ success: true, message: "Saved to your wishlist", wishlist: user.wishlist });
    } catch (error) {
        fail(res, error);
    }
};

const removeFromWishlist = async (req, res) => {
    try {
        const user = await userModel.findByIdAndUpdate(
            req.userId,
            { $pull: { wishlist: req.body.productId } },
            { returnDocument: "after", projection: { wishlist: 1 } },
        );
        res.json({ success: true, message: "Removed from your wishlist", wishlist: user.wishlist });
    } catch (error) {
        fail(res, error);
    }
};

export {
    getProfile,
    updateProfile,
    addAddress,
    updateAddress,
    removeAddress,
    setDefaultAddress,
    addToWishlist,
    removeFromWishlist,
};
