import { z } from "zod";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id");
const text = z.string().trim().min(1, "Required");

// ---------- users ----------

export const registerSchema = z.object({
    name: text.max(100),
    email: z.string().trim().pipe(z.email("Please enter a valid email")),
    // bcrypt only uses the first 72 bytes of a password
    password: z.string().min(6, "Password must be at least 6 characters").max(72),
});

// Used for both customer and admin login
export const loginSchema = z.object({
    email: text,
    password: z.string().min(1, "Required"),
});

// ---------- cart ----------

export const cartAddSchema = z.object({
    itemId: objectId,
    size: text,
});

export const cartUpdateSchema = z.object({
    itemId: objectId,
    size: text,
    quantity: z.number().int().min(0).max(100),
});

// ---------- products ----------

// Sent as multipart form fields, so every value arrives as a string
export const addProductSchema = z.object({
    name: text.max(200),
    description: text.max(5000),
    price: z.coerce.number().positive("Price must be more than 0"),
    category: text,
    subCategory: text,
    sizes: z.string().refine((value) => {
        try {
            const sizes = JSON.parse(value);
            return Array.isArray(sizes) && sizes.length > 0 && sizes.every((size) => typeof size === "string");
        } catch {
            return false;
        }
    }, "Select at least one size"),
    bestSeller: z.enum(["true", "false"]).optional(),
});

export const removeProductSchema = z.object({ id: objectId });

export const singleProductSchema = z.object({ productId: objectId });

// ---------- orders ----------

export const ORDER_STATUSES = ["Order Placed", "Packing", "Shipped", "Out for delivery", "Delivered"];

const addressSchema = z.object({
    firstName: text.max(100),
    lastName: text.max(100),
    email: z.string().trim().pipe(z.email("Please enter a valid email")),
    street: text.max(300),
    city: text.max(100),
    state: text.max(100),
    zipcode: text.max(20),
    country: text.max(100),
    phone: text.max(20),
});

// The store sends whole product objects; only these fields are kept; prices come from the database
const orderItemSchema = z.object({
    _id: objectId,
    size: text,
    quantity: z.number().int().positive().max(100),
});

export const placeOrderSchema = z.object({
    items: z.array(orderItemSchema).min(1, "Your cart is empty").max(100),
    address: addressSchema,
});

export const verifyStripeSchema = z.object({ orderId: objectId });

export const verifyRazorpaySchema = z.object({
    orderId: objectId,
    razorpay_order_id: z.string().optional(),
    razorpay_payment_id: z.string().optional(),
    razorpay_signature: z.string().optional(),
});

export const updateStatusSchema = z.object({
    orderId: objectId,
    status: z.enum(ORDER_STATUSES, "Invalid status"),
});
