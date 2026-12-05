// Checks the settings the server needs before it starts, so a missing value fails the
// deploy with a clear message instead of breaking requests later.

export const isProduction = () => process.env.NODE_ENV === "production";

// Returns { errors, warnings }. Errors stop the server; warnings are only printed.
export const checkEnv = (env = process.env) => {
    const errors = [];
    const warnings = [];
    const production = env.NODE_ENV === "production";

    for (const name of ["MONGODB_URL", "JWT_SECRET", "ADMIN_EMAIL", "ADMIN_PASSWORD"]) {
        if (!env[name]) errors.push(`${name} is not set`);
    }

    if (production) {
        // Anyone who can guess the secret can sign in as any customer or as the admin
        if (env.JWT_SECRET && env.JWT_SECRET.length < 32) {
            errors.push("JWT_SECRET must be at least 32 characters in production");
        }
        if (env.ADMIN_PASSWORD && env.ADMIN_PASSWORD.length < 12) {
            errors.push("ADMIN_PASSWORD must be at least 12 characters in production");
        }
        // Without it, any website could call the API from a shopper's browser
        if (!env.CORS_ORIGINS) {
            errors.push("CORS_ORIGINS must list the storefront and admin addresses in production");
        }
        if (env.RESEND_API_KEY && !env.EMAIL_FROM?.trim()) {
            errors.push("EMAIL_FROM must be set when RESEND_API_KEY is configured");
        }
        if (!env.STORE_URL || env.STORE_URL.includes("localhost")) {
            warnings.push("STORE_URL is not set to the live storefront, so links in emails won't work");
        }
        if (!env.RESEND_API_KEY && !env.SMTP_HOST) {
            warnings.push("No email provider is configured, so email requests will fail");
        }
        if (!env.CLOUDINARY_NAME) {
            warnings.push("Cloudinary is not set up, so products can't be added with images");
        }
        if (env.STRIPE_SECRET_KEY && !env.STRIPE_WEBHOOK_SECRET) {
            warnings.push("STRIPE_WEBHOOK_SECRET is not set: card payments are only recorded when the shopper returns to the store");
        }
        if (env.RAZORPAY_KEY_ID && !env.RAZORPAY_WEBHOOK_SECRET) {
            warnings.push("RAZORPAY_WEBHOOK_SECRET is not set: UPI payments are only recorded when the shopper returns to the store");
        }
    }

    return { errors, warnings };
};
