import mongoose from "mongoose";

// A delivery address saved for reuse at checkout. Same fields as an order's address.
const addressSchema = new mongoose.Schema({
    firstName: { type: String, required: true },
    lastName: { type: String, required: true },
    email: { type: String, required: true },
    street: { type: String, required: true },
    city: { type: String, required: true },
    state: { type: String, required: true },
    zipcode: { type: String, required: true },
    country: { type: String, required: true },
    phone: { type: String, required: true },
});

const userSchema = new mongoose.Schema({
    name : {type:String , required:true},
    email :{type:String , required:true, unique:true},
    password :{type:String , required:true},
    cartData : {type:Object ,default:{}},

    // The first address is the default one at checkout
    addresses: { type: [addressSchema], default: [] },
    wishlist: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: "product" }], default: [] },

    // Accounts created before v2 have no value here and are treated as verified,
    // so existing customers aren't stopped at checkout
    emailVerified: { type: Boolean },
    emailVerifyToken: { type: String },
    emailVerifyExpires: { type: Date },

    passwordResetToken: { type: String },
    passwordResetExpires: { type: Date },
    // Goes up by one when the password changes. Login tokens carry the number they
    // were issued with, so every older session stops working.
    sessionVersion: { type: Number, default: 0 },
},{minimize:false})

const userModel = mongoose.models.user || mongoose.model('user',userSchema)

export default userModel
