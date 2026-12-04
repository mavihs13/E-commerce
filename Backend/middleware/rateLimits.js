import { rateLimit, ipKeyGenerator } from "express-rate-limit";

// Request limits. Each limiter counts requests per key (an address, an account, or an
// email address) in a time window and answers 429 with { success: false, message } when
// the key has used up its share. Counts are kept in memory, which suits one server; to
// run several, give each limiter a shared store (see rate-limit-redis).
//
// RATE_LIMITS=off switches them all off. Tests run without them unless RATE_LIMITS=on.

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

export const rateLimitsOff = () =>
    process.env.RATE_LIMITS === "off" || (process.env.NODE_ENV === "test" && process.env.RATE_LIMITS !== "on");

// The address the request came from. IPv6 addresses are grouped by their /56 network,
// since one connection usually gets a whole block of them.
const ip = (req) => ipKeyGenerator(req.ip || "");
const email = (req) => String(req.body?.email || "").trim().toLowerCase();

const waitText = (resetTime) => {
    const seconds = Math.max(1, Math.ceil(((resetTime?.getTime?.() ?? Date.now() + MINUTE) - Date.now()) / 1000));
    if (seconds < 90) return "a minute";
    const minutes = Math.ceil(seconds / 60);
    if (minutes < 90) return `${minutes} minutes`;
    return `${Math.ceil(minutes / 60)} hours`;
};

const limiter = ({ windowMs, limit, key = ip, message }) =>
    rateLimit({
        windowMs,
        limit,
        keyGenerator: key,
        skip: rateLimitsOff,
        // RateLimit and RateLimit-Policy headers, plus Retry-After on refusals
        standardHeaders: "draft-8",
        legacyHeaders: false,
        handler: (req, res, next, options) => {
            res.status(options.statusCode).json({
                success: false,
                rateLimited: true,
                message: `${message} Try again in ${waitText(req.rateLimit?.resetTime)}.`,
            });
        },
    });

// Every API request, per address
export const apiLimiter = limiter({
    windowMs: MINUTE,
    limit: () => Number(process.env.API_RATE_LIMIT) || 300,
    message: "Too many requests from your connection.",
});

// Signing in, per address and email: slows down password guessing against one account
export const loginLimiter = limiter({
    windowMs: 15 * MINUTE,
    limit: 10,
    key: (req) => `${ip(req)}|${email(req)}`,
    message: "Too many sign-in attempts.",
});

// Signing in, registering and password resets, per address: slows down trying many accounts
export const authLimiter = limiter({
    windowMs: 15 * MINUTE,
    limit: 50,
    message: "Too many attempts from your connection.",
});

export const registerLimiter = limiter({
    windowMs: HOUR,
    limit: 10,
    message: "Too many new accounts from your connection.",
});

// Emails the store sends on request (password reset, confirmation link), per address and per
// recipient, so nobody can flood an inbox
export const emailIpLimiter = limiter({
    windowMs: HOUR,
    limit: 10,
    message: "Too many emails requested from your connection.",
});
export const emailRecipientLimiter = limiter({
    windowMs: HOUR,
    limit: 3,
    key: (req) => (req.userId ? `user:${req.userId}` : `email:${email(req)}`),
    message: "We've sent several emails already. Check your inbox and spam folder.",
});

// Signed-in actions, per account (these run after the sign-in check, so req.userId is set)
const perUser = (req) => (req.userId ? `user:${req.userId}` : ip(req));

export const orderLimiter = limiter({
    windowMs: HOUR,
    limit: 30,
    key: perUser,
    message: "Too many orders started.",
});

// Stops guessing discount codes
export const couponLimiter = limiter({
    windowMs: 15 * MINUTE,
    limit: 20,
    key: perUser,
    message: "Too many discount codes tried.",
});

export const reviewLimiter = limiter({
    windowMs: HOUR,
    limit: 20,
    key: perUser,
    message: "Too many reviews saved.",
});
