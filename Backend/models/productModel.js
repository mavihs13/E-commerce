import mongoose from 'mongoose'

// One entry per size the product comes in, with how many are left
const sizeSchema = new mongoose.Schema({
    size: { type: String, required: true, trim: true },
    stock: { type: Number, required: true, min: 0 },
}, { _id: false })

const productSchema = new mongoose.Schema({
    name : {type:String , required:true},
    description : {type:String , required:true},
    price : {type : Number , required:true},
    image: {type:Array , required:true},
    category :{type:String , required:true},
    subCategory:{type:String, required:true},
    sizes: {
        type: [sizeSchema],
        validate: { validator: (sizes) => sizes.length > 0, message: 'A product needs at least one size' },
    },
    bestSeller: {type:Boolean},
    date:{type:Number, required:true},

    // Optional details shown on the product page
    material: { type: String, trim: true },
    color: { type: String, trim: true },
    fit: { type: String, trim: true },
    occasion: { type: String, trim: true },
    care: { type: String, trim: true },

    // From customers' reviews, kept up to date when a review is saved or removed
    ratingAvg: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
})

// Lets the store search by whole words, best matches first (name counts most)
productSchema.index(
    { name: 'text', color: 'text', material: 'text', description: 'text' },
    { name: 'product_search', weights: { name: 10, color: 5, material: 3, description: 1 } }
)

const productModel = mongoose.models.product || mongoose.model("product",productSchema);

export default productModel;
