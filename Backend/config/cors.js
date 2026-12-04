// Which websites may call the API from a browser. CORS_ORIGINS is a comma-separated list
// of addresses, such as "https://shop.example.com,https://admin.example.com".
// A "*" stands for one part of a host name, so "https://my-shop-*.vercel.app" also lets
// Vercel preview deployments in. Without CORS_ORIGINS every site is allowed, which is
// only accepted outside production (config/env.js stops a production server without it).

const toPattern = (origin) => {
    const escaped = origin
        .trim()
        .replace(/\/+$/, "")
        .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
        .replace(/\*/g, "[a-z0-9-]+");
    return new RegExp(`^${escaped}$`, "i");
};

export const allowedOrigins = (value = process.env.CORS_ORIGINS) =>
    (value || "")
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean)
        .map(toPattern);

// Requests without an Origin header (curl, payment webhooks, health checks) aren't from a
// browser page, so CORS doesn't apply to them
export const isAllowedOrigin = (origin, patterns = allowedOrigins()) =>
    !origin || patterns.length === 0 || patterns.some((pattern) => pattern.test(origin));

// For the cors package and Socket.io, which both take an origin callback
export const corsOrigin = (origin, callback) => callback(null, isAllowedOrigin(origin));
