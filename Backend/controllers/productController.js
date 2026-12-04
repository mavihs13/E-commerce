import {v2 as cloudinary} from "cloudinary";
import mongoose from "mongoose";
import productModel from "../models/productModel.js";
import orderModel from "../models/orderModel.js";
import reviewModel from "../models/reviewModel.js";
import { CANCELLED } from "../utils/orderStatus.js";
import { getPublicIdFromUrl } from "../utils/cloudinaryImage.js";
import { notifyNewProduct, notifyProductChanges, notifyProductRemoved } from "../utils/productNotifications.js";

const IMAGE_SLOTS = ["image1", "image2", "image3", "image4"];
const SIZE_ORDER = ["XS", "S", "M", "L", "XL", "XXL", "XXXL"];

// Uploaded files by slot: [file or undefined] x 4
const uploadedFiles = (files = {}) => IMAGE_SLOTS.map((slot) => files[slot]?.[0]);

// Uploads the files to Cloudinary, keeping their slots: [url or undefined] x 4
const uploadImages = (files) =>
    Promise.all(
        files.map(async (file) => {
            if (!file) return undefined;
            const result = await cloudinary.uploader.upload(file.path, { resource_type: "image" });
            return result.secure_url;
        })
    );

const destroyImages = async (urls) => {
    const results = await Promise.allSettled(
        urls
            .map(getPublicIdFromUrl)
            .filter(Boolean)
            .map((publicId) => cloudinary.uploader.destroy(publicId))
    );
    results
        .filter((result) => result.status === "rejected")
        .forEach((result) => console.log("Cloudinary image delete failed:", result.reason));
};

// Orders keep a copy of each product, images included, so an image is only
// deleted from Cloudinary when no order shows it
const destroyImagesNotInOrders = async (urls) => {
    if (urls.length === 0) return;
    const orders = await orderModel.find({ "items.image": { $in: urls } }, { "items.image": 1 }).lean();
    const used = new Set(orders.flatMap((order) => order.items.flatMap((item) => item.image || [])));
    await destroyImages(urls.filter((url) => !used.has(url)));
};

// The validated form fields, as stored on the product
const productFields = (body) => ({
    name: body.name,
    description: body.description,
    price: body.price,
    category: body.category,
    subCategory: body.subCategory,
    sizes: body.sizes,
    bestSeller: body.bestSeller,
    material: body.material,
    color: body.color,
    fit: body.fit,
    occasion: body.occasion,
    care: body.care,
});

// function for add product
const addProduct = async(req,res)=>{
    try {
        const files = uploadedFiles(req.files);
        if (!files.some(Boolean)) {
            return res.json({ success: false, message: "Add at least one image" });
        }

        const imagesUrl = (await uploadImages(files)).filter(Boolean);

        const product = new productModel({
            ...productFields(req.body),
            image: imagesUrl,
            date: Date.now(),
        });
        await product.save();
        await notifyNewProduct(product);

        res.json({success:true , message:"product add successfully"})

    } catch (error) {
        console.log(error);
        res.json({success:false,message:error.message})
    }
}

// function for editing a product
// Each of the four image slots keeps its current image (named in `images`),
// gets a newly uploaded file, or is emptied. Images no longer used are deleted.
const updateProduct = async (req, res) => {
    try {
        const { id, images: keptImages } = req.body;

        const product = await productModel.findById(id);
        if (!product) {
            return res.json({ success: false, message: "product not found" });
        }

        // Only the product's own images can be kept, so it can't be pointed at any other URL
        if (keptImages.some((url) => url && !product.image.includes(url))) {
            return res.json({ success: false, message: "Unknown image" });
        }

        const files = uploadedFiles(req.files);
        if (!IMAGE_SLOTS.some((_, slot) => files[slot] || keptImages[slot])) {
            return res.json({ success: false, message: "Add at least one image" });
        }

        const uploaded = await uploadImages(files);
        const before = product.toObject();
        const oldImages = [...product.image];
        const image = IMAGE_SLOTS.map((_, slot) => uploaded[slot] || keptImages[slot]).filter(Boolean);

        Object.assign(product, productFields(req.body), { image });
        try {
            await product.save();
        } catch (error) {
            await destroyImages(uploaded.filter(Boolean));
            throw error;
        }

        await destroyImagesNotInOrders(oldImages.filter((url) => !image.includes(url)));
        await notifyProductChanges(before, product);

        res.json({ success: true, message: "product updated", product });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: error.message });
    }
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const SORTS = {
    newest: { date: -1, _id: -1 },
    "price-asc": { price: 1, _id: 1 },
    "price-desc": { price: -1, _id: 1 },
    // Best rated first; among equal ratings, the one with more reviews
    rating: { ratingAvg: -1, ratingCount: -1, _id: 1 },
};

//function for list product
// With no query parameters this returns every product, as it always has.
// Filters: q (search), category, subCategory, size and color (comma-separated lists),
// minPrice, maxPrice, bestSeller=true, inStock=true. Order with sort.
// Passing page or limit returns one page plus total and pages.
const listProducts = async(req,res)=>{

    try {
        const { q, category, subCategory, size, color, minPrice, maxPrice, bestSeller, inStock, sort, page, limit } = req.query;

        let filter = {};
        if (category?.length) filter.category = { $in: category };
        if (subCategory?.length) filter.subCategory = { $in: subCategory };
        if (color?.length) filter.color = { $in: color };
        if (bestSeller) filter.bestSeller = true;
        if (size?.length) {
            // Only sizes that are actually in stock count
            filter.sizes = { $elemMatch: { size: { $in: size }, stock: { $gt: 0 } } };
        } else if (inStock) {
            filter["sizes.stock"] = { $gt: 0 };
        }
        if (minPrice !== undefined || maxPrice !== undefined) {
            filter.price = {};
            if (minPrice !== undefined) filter.price.$gte = minPrice;
            if (maxPrice !== undefined) filter.price.$lte = maxPrice;
        }

        // Whole words use the text index and rank the best matches first. When nothing
        // matches (say a half-typed word, "shi"), fall back to a substring match on the name.
        let textSearch = false;
        if (q) {
            const textFilter = { ...filter, $text: { $search: q } };
            if (await productModel.exists(textFilter)) {
                filter = textFilter;
                textSearch = true;
            } else {
                filter.name = { $regex: escapeRegex(q), $options: "i" };
            }
        }

        let order = SORTS[sort];
        if (!order && (sort === "relevant" || textSearch)) {
            order = textSearch ? { score: { $meta: "textScore" }, _id: 1 } : SORTS.newest;
        }

        const query = productModel.find(filter);
        if (order) query.sort(order);

        if (page === undefined && limit === undefined) {
            const products = await query;
            return res.json({ success: true, products });
        }

        const perPage = limit ?? 12;
        const currentPage = page ?? 1;
        const [products, total] = await Promise.all([
            query.skip((currentPage - 1) * perPage).limit(perPage),
            productModel.countDocuments(filter),
        ]);

        res.json({
            success: true,
            products,
            total,
            page: currentPage,
            pages: Math.max(1, Math.ceil(total / perPage)),
        });
    } catch (error) {
        console.log(error);
        res.json({success:false,message:error.message});
    }

}

// The choices the store offers as filters, taken from the products that exist
const productFilters = async (req, res) => {
    try {
        const [colors, sizes, prices] = await Promise.all([
            productModel.distinct("color"),
            productModel.distinct("sizes.size"),
            productModel.aggregate([{ $group: { _id: null, min: { $min: "$price" }, max: { $max: "$price" } } }]),
        ]);

        const rank = (size) => (SIZE_ORDER.includes(size) ? SIZE_ORDER.indexOf(size) : SIZE_ORDER.length);
        res.json({
            success: true,
            colors: colors.filter(Boolean).sort((a, b) => a.localeCompare(b)),
            sizes: sizes.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b)),
            minPrice: prices[0]?.min ?? 0,
            maxPrice: prices[0]?.max ?? 0,
        });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: error.message });
    }
};

//function for removing product
 const removeProduct = async(req,res)=>{

    try {
        const product = await productModel.findByIdAndDelete(req.body.id)
        if (!product) {
            return res.json({success:false,message:"product not found"})
        }
        await reviewModel.deleteMany({ productId: product._id })

        // Past orders link to the product's images, so they're only deleted when no order uses them.
        // Older orders store the product id as a string, newer ones as an ObjectId.
        const usedInOrders = await orderModel.exists({'items._id':{$in:[product._id,String(product._id)]}})
        if (!usedInOrders) {
            await destroyImages(product.image)
        }

        await notifyProductRemoved(product);
        res.json({success:true,message:"product removed successfully"})
    } catch (error) {
        console.log(error);
        res.json({success:false,message:error.message});
    }

 }

 //function for single product info
 const singleproduct=async(req,res)=>{
    try {
        const {productId} = req.body;

        const product = await productModel.findById(productId);
        if (!product) {
            return res.json({ success: false, message: "product not found" });
        }
        res.json({success:true,product})
    } catch (error) {
        console.log(error);
        res.json({success:false,message:error.message});
    }

 }

 // Products most often in the same orders as this one, most orders first.
 // Only orders that went ahead count: cancelled ones and unpaid online ones are left out.
 // Answers with product ids; the store already has the products themselves.
 const TOGETHER_LIMIT = 4
 // The most recent orders of the product to look through
 const TOGETHER_ORDERS = 500

 const boughtTogether = async(req,res)=>{
    try {
        const { productId } = req.query;
        const _id = new mongoose.Types.ObjectId(productId);
        // Older orders store the product id as a string, newer ones as an ObjectId
        const ids = [_id, productId];

        const rows = await orderModel.aggregate([
            {
                $match: {
                    "items._id": { $in: ids },
                    status: { $ne: CANCELLED },
                    $or: [{ payment: true }, { paymentMethod: "COD" }],
                },
            },
            { $sort: { date: -1 } },
            { $limit: TOGETHER_ORDERS },
            { $unwind: "$items" },
            { $match: { "items._id": { $nin: ids } } },
            // The same product in two sizes in one order counts once
            { $group: { _id: { $toString: "$items._id" }, orders: { $addToSet: "$_id" } } },
            { $project: { count: { $size: "$orders" } } },
            { $sort: { count: -1, _id: 1 } },
            { $limit: TOGETHER_LIMIT * 3 },
        ]);

        // Leave out products since removed from the store or sold out in every size
        const available = await productModel.find(
            { _id: { $in: rows.map((row) => row._id).filter((id) => mongoose.isValidObjectId(id)) }, "sizes.stock": { $gt: 0 } },
            { _id: 1 },
        );
        const availableIds = new Set(available.map((product) => String(product._id)));
        const products = rows
            .filter((row) => availableIds.has(row._id))
            .slice(0, TOGETHER_LIMIT)
            .map((row) => ({ productId: row._id, orders: row.count }));

        res.json({ success: true, products });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: error.message });
    }
 }

 export {listProducts,addProduct,updateProduct,removeProduct,singleproduct,productFilters,boughtTogether};
