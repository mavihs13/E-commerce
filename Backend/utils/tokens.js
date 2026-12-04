import crypto from "crypto";

// One-time tokens for password reset and email verification links.
// The email gets the token; the database only keeps its SHA-256 hash, so
// someone who reads the database can't use the links.

export const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

export const createOneTimeToken = () => {
    const token = crypto.randomBytes(32).toString("hex");
    return { token, hash: hashToken(token) };
};

export const HOUR = 60 * 60 * 1000;
