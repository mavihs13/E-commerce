import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const resend = vi.hoisted(() => ({
    constructor: vi.fn(),
    send: vi.fn(),
}));

vi.mock("resend", () => ({
    Resend: class {
        constructor(apiKey) {
            resend.constructor(apiKey);
            this.emails = { send: resend.send };
        }
    },
}));

import { sendEmail, sendVerificationEmail } from "../utils/email.js";

const originalEnv = {
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    EMAIL_FROM: process.env.EMAIL_FROM,
    SMTP_HOST: process.env.SMTP_HOST,
};

beforeEach(() => {
    process.env.RESEND_API_KEY = "test-resend-key";
    process.env.EMAIL_FROM = "Z-Collections <no-reply@example.com>";
    delete process.env.SMTP_HOST;
    resend.constructor.mockClear();
    resend.send.mockReset().mockResolvedValue({ data: { id: "email-id" }, error: null });
});

afterEach(() => {
    for (const [name, value] of Object.entries(originalEnv)) {
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
    }
});

describe("Resend email delivery", () => {
    it("sends a verification email with the storefront link and configured sender", async () => {
        await sendVerificationEmail(
            { name: "Asha", email: "asha@example.com" },
            "a".repeat(64),
        );

        expect(resend.constructor).toHaveBeenCalledWith("test-resend-key");
        expect(resend.send).toHaveBeenCalledWith(expect.objectContaining({
            from: "Z-Collections <no-reply@example.com>",
            to: "asha@example.com",
            subject: "Confirm your email",
            html: expect.stringContaining("http://localhost:5173/verify-email/" + "a".repeat(64)),
            text: expect.stringContaining("http://localhost:5173/verify-email/" + "a".repeat(64)),
        }));
    });

    it("surfaces Resend API errors to the caller", async () => {
        resend.send.mockResolvedValue({ data: null, error: { message: "Sender domain is not verified" } });

        await expect(sendEmail({
            to: "asha@example.com",
            subject: "Test",
            text: "Test",
            html: "<p>Test</p>",
        })).rejects.toThrow("Resend could not send the email: Sender domain is not verified");
    });
});
