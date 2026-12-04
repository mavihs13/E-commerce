import mongoose from 'mongoose'

// A customer's review of a product they received. One per customer per product:
// writing again edits the same review.
const reviewSchema = new mongoose.Schema({
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'product', required: true },
    userId: { type: String, required: true },
    // Shown with the review, e.g. "Asha V."
    name: { type: String, required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    title: { type: String, trim: true },
    comment: { type: String, required: true, trim: true },
    // How the size felt: "small", "true" (true to size) or "large"
    fit: { type: String, enum: ['small', 'true', 'large'] },
    // The size they bought, from their order
    size: { type: String },
    // Hidden by the store (e.g. abusive or off-topic): not shown to shoppers and not
    // counted in the rating. The customer still sees it, marked as hidden.
    hidden: { type: Boolean, default: false },
    // The store's public answer, shown under the review
    reply: {
        type: new mongoose.Schema({ text: { type: String, required: true, trim: true }, at: { type: Date, required: true } }, { _id: false }),
    },
}, { timestamps: true })

reviewSchema.index({ productId: 1, userId: 1 }, { unique: true })
reviewSchema.index({ productId: 1, createdAt: -1 })
// The admin's list, newest first
reviewSchema.index({ createdAt: -1 })

const reviewModel = mongoose.models.review || mongoose.model('review', reviewSchema)

export default reviewModel
