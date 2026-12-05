import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { api, registerUser } from "./helpers.js";
import { checkEnv } from "../config/env.js";
import { allowedOrigins, isAllowedOrigin } from "../config/cors.js";

// Limits are off in tests unless RATE_LIMITS=on. Counts last for the whole file, so each
// test uses its own email addresses.
describe("rate limits", () => {
    beforeAll(() => {
        process.env.RATE_LIMITS = "on";
    });
    afterAll(() => {
        delete process.env.RATE_LIMITS;
    });

    it("refuses the 11th sign-in for one email within 15 minutes, with a reason", async () => {
        const body = { email: "guess@test.com", password: "wrong-password" };
        for (let i = 0; i < 10; i += 1) {
            const res = await api().post("/api/user/login").send(body);
            expect(res.status).toBe(200);
        }
        const res = await api().post("/api/user/login").send(body);
        expect(res.status).toBe(429);
        expect(res.body).toMatchObject({ success: false, rateLimited: true });
        expect(res.body.message).toMatch(/^Too many sign-in attempts\. Try again in \d+ minutes\.$/);
        expect(Number(res.headers["retry-after"])).toBeGreaterThan(0);
        expect(res.headers.ratelimit).toBeDefined();
    });

    it("counts each email separately, so other shoppers can still sign in", async () => {
        const user = await registerUser({ email: "someone-else@test.com" });
        const res = await api().post("/api/user/login").send({ email: user.email, password: user.password });
        expect(res.body.success).toBe(true);
    });

    it("counts sign-ins to the admin panel too", async () => {
        const body = { email: "admin-guess@test.com", password: "wrong-password" };
        for (let i = 0; i < 10; i += 1) await api().post("/api/user/admin").send(body);
        const res = await api().post("/api/user/admin").send(body);
        expect(res.status).toBe(429);
    });

    it("sends at most 3 password reset emails an hour to one address", async () => {
        const body = { email: "reset-me@test.com" };
        for (let i = 0; i < 3; i += 1) {
            expect((await api().post("/api/user/forgot-password").send(body)).body.success).toBe(true);
        }
        const res = await api().post("/api/user/forgot-password").send(body);
        expect(res.status).toBe(429);
        expect(res.body.message).toMatch(/Check your inbox/);
    });

    it("limits discount code guesses per account", async () => {
        const user = await registerUser();
        const send = () => api().post("/api/coupon/apply").set("token", user.token).send({ code: "GUESS1", subtotal: 1000 });
        for (let i = 0; i < 20; i += 1) expect((await send()).status).toBe(200);
        const res = await send();
        expect(res.status).toBe(429);
        expect(res.body.message).toMatch(/^Too many discount codes tried\./);
        // Another shopper isn't affected
        const other = await registerUser();
        const theirs = await api().post("/api/coupon/apply").set("token", other.token).send({ code: "GUESS1", subtotal: 1000 });
        expect(theirs.status).toBe(200);
    });

    it("can be switched off with RATE_LIMITS=off", async () => {
        process.env.RATE_LIMITS = "off";
        try {
            const res = await api().post("/api/user/login").send({ email: "guess@test.com", password: "wrong-password" });
            expect(res.status).toBe(200);
        } finally {
            process.env.RATE_LIMITS = "on";
        }
    });
});

describe("CORS", () => {
    afterEach(() => {
        delete process.env.CORS_ORIGINS;
    });

    it("lets every site in when CORS_ORIGINS isn't set (development)", async () => {
        const res = await api().get("/api/product/filters").set("Origin", "http://localhost:5173");
        expect(res.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
    });

    it("lets only the listed sites in", async () => {
        process.env.CORS_ORIGINS = "https://shop.example.com, https://admin.example.com/";
        const shop = await api().get("/api/product/filters").set("Origin", "https://shop.example.com");
        expect(shop.headers["access-control-allow-origin"]).toBe("https://shop.example.com");
        const admin = await api().options("/api/order/list").set("Origin", "https://admin.example.com").set("Access-Control-Request-Method", "POST");
        expect(admin.status).toBe(204);
        expect(admin.headers["access-control-allow-origin"]).toBe("https://admin.example.com");
        const other = await api().get("/api/product/filters").set("Origin", "https://evil.example.com");
        expect(other.headers["access-control-allow-origin"]).toBeUndefined();
    });

    it("allows the deployed storefront and admin origins", () => {
        const origins = allowedOrigins("https://z-collection-nine.vercel.app,https://z-collection-admin-iota.vercel.app");
        expect(isAllowedOrigin("https://z-collection-nine.vercel.app", origins)).toBe(true);
        expect(isAllowedOrigin("https://z-collection-admin-iota.vercel.app", origins)).toBe(true);
        expect(isAllowedOrigin("https://unlisted.vercel.app", origins)).toBe(false);
    });

    it("matches one part of a host name with *", () => {
        const patterns = allowedOrigins("https://my-shop-*.vercel.app");
        expect(isAllowedOrigin("https://my-shop-git-main-team.vercel.app", patterns)).toBe(true);
        expect(isAllowedOrigin("https://my-shop-x.evil.app", patterns)).toBe(false);
        expect(isAllowedOrigin("https://my-shop-a.b.vercel.app", patterns)).toBe(false);
        expect(isAllowedOrigin("http://my-shop-a.vercel.app", patterns)).toBe(false);
    });

    it("allows requests that don't come from a web page", () => {
        expect(isAllowedOrigin(undefined, allowedOrigins("https://shop.example.com"))).toBe(true);
    });
});

describe("headers and health", () => {
    it("sends security headers and hides the framework", async () => {
        const res = await api().get("/api/product/filters");
        expect(res.headers["x-content-type-options"]).toBe("nosniff");
        expect(res.headers["strict-transport-security"]).toMatch(/max-age=/);
        expect(res.headers["x-powered-by"]).toBeUndefined();
        expect(res.headers["cross-origin-resource-policy"]).toBe("cross-origin");
    });

    it("reports a healthy server with its database", async () => {
        const res = await api().get("/health");
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ status: "ok", database: true });
    });

    it("refuses request bodies over 100 KB", async () => {
        const res = await api().post("/api/user/login").send({ email: "a@test.com", password: "x".repeat(110 * 1024) });
        expect(res.status).toBe(413);
        expect(res.body.success).toBe(false);
    });
});

describe("startup checks", () => {
    const base = {
        MONGODB_URL: "mongodb://localhost",
        JWT_SECRET: "x".repeat(48),
        ADMIN_EMAIL: "admin@example.com",
        ADMIN_PASSWORD: "a-long-admin-password",
    };

    it("needs the database, secret and admin login", () => {
        expect(checkEnv({}).errors).toEqual([
            "MONGODB_URL is not set",
            "JWT_SECRET is not set",
            "ADMIN_EMAIL is not set",
            "ADMIN_PASSWORD is not set",
        ]);
        expect(checkEnv(base).errors).toEqual([]);
    });

    it("in production, needs a strong secret and password and the allowed sites", () => {
        const { errors } = checkEnv({ ...base, NODE_ENV: "production", JWT_SECRET: "short", ADMIN_PASSWORD: "admin123" });
        expect(errors).toEqual([
            "JWT_SECRET must be at least 32 characters in production",
            "ADMIN_PASSWORD must be at least 12 characters in production",
            "CORS_ORIGINS must list the storefront and admin addresses in production",
        ]);
    });

    it("in production, warns about settings that leave features half working", () => {
        const { errors, warnings } = checkEnv({
            ...base,
            NODE_ENV: "production",
            CORS_ORIGINS: "https://shop.example.com",
            STRIPE_SECRET_KEY: "sk_live_x",
        });
        expect(errors).toEqual([]);
        expect(warnings.join(" ")).toMatch(/STORE_URL/);
        expect(warnings.join(" ")).toMatch(/STRIPE_WEBHOOK_SECRET/);
    });

    it("requires a sender address when Resend is configured", () => {
        const { errors } = checkEnv({
            ...base,
            NODE_ENV: "production",
            CORS_ORIGINS: "https://shop.example.com",
            STORE_URL: "https://shop.example.com",
            RESEND_API_KEY: "configured",
            EMAIL_FROM: "  ",
        });

        expect(errors).toContain("EMAIL_FROM must be set when RESEND_API_KEY is configured");
    });
});
