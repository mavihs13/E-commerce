import { describe, it, expect } from "vitest";
import { api } from "./helpers.js";

describe("app", () => {
    it("answers the health check", async () => {
        const res = await api().get("/");
        expect(res.status).toBe(200);
        expect(res.text).toBe("API WORKING");
    });

    it("returns JSON for unknown routes", async () => {
        const res = await api().get("/api/nope");
        expect(res.status).toBe(404);
        expect(res.body).toEqual({ success: false, message: "Not found: GET /api/nope" });
    });

    it("returns JSON for a malformed JSON body", async () => {
        const res = await api()
            .post("/api/user/login")
            .set("Content-Type", "application/json")
            .send('{"email": ');
        expect(res.status).toBe(400);
        expect(res.body.success).toBe(false);
    });
});
