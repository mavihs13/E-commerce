import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        environment: "node",
        setupFiles: ["./tests/setup.js"],
        // Dummy values: Stripe, Razorpay and Cloudinary are mocked in the tests that use them
        env: {
            JWT_SECRET: "test-jwt-secret",
            ADMIN_EMAIL: "admin@test.com",
            ADMIN_PASSWORD: "admin-password",
            STRIPE_SECRET_KEY: "sk_test_dummy",
            RAZORPAY_KEY_ID: "rzp_test_dummy",
            RAZORPAY_KEY_SECRET: "rzp_test_secret",
        },
        testTimeout: 20000,
        // The first run downloads a MongoDB binary for mongodb-memory-server
        hookTimeout: 300000,
    },
});
