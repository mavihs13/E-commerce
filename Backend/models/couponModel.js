import mongoose from 'mongoose'

// A discount code customers enter at checkout
const couponSchema = new mongoose.Schema({
    // Stored in capitals; customers can type it in any case
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    // Shown to customers, e.g. "10% off your first order"
    description: { type: String, trim: true },
    // "percent" takes value% off the items; "flat" takes value rupees off
    type: { type: String, enum: ['percent', 'flat'], required: true },
    value: { type: Number, required: true, min: 0 },
    // The items must cost at least this much (delivery not counted)
    minOrder: { type: Number, default: 0, min: 0 },
    // Largest discount a percentage code can give; empty means no cap
    maxDiscount: { type: Number, min: 0 },
    expiresAt: { type: Date },
    // How many orders can use it in total; empty means no limit
    usageLimit: { type: Number, min: 1 },
    usedCount: { type: Number, default: 0, min: 0 },
    // How many orders each customer can use it on; 0 means no limit
    perUserLimit: { type: Number, default: 1, min: 0 },
    active: { type: Boolean, default: true },
    // Listed as an offer in the cart; otherwise customers need to know the code
    public: { type: Boolean, default: false },
}, { timestamps: true })

const couponModel = mongoose.models.coupon || mongoose.model('coupon', couponSchema)

export default couponModel
