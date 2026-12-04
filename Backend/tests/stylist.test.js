import { describe, it, expect, beforeEach, afterEach } from "vitest";
import Anthropic from "@anthropic-ai/sdk";
import { api, createProduct, registerUser } from "./helpers.js";
import { setStylistClient } from "../controllers/stylistController.js";
import { createRateLimit } from "../utils/rateLimit.js";

// A stand-in for the Claude client. Each call to beta.messages.stream plays the next scripted
// reply: a list of text and tool_use blocks, with an optional stop_reason. Requests are kept.
const fakeClient = (script) => {
    const requests = [];
    let round = 0;
    const client = {
        requests,
        beta: {
            messages: {
                stream: (params, options) => {
                    // Copy the conversation as it was sent: the caller keeps adding to it
                    requests.push({ ...structuredClone(params), signal: options?.signal });
                    const step = script[Math.min(round++, script.length - 1)];
                    if (step instanceof Error) {
                        return { [Symbol.asyncIterator]: () => ({ next: () => Promise.reject(step) }), finalMessage: () => Promise.reject(step) };
                    }
                    const blocks = step.blocks.map((block, index) => (block.type === "tool_use" ? { id: `tool_${round}_${index}`, ...block } : block));
                    const message = {
                        content: blocks,
                        stop_reason: step.stop_reason ?? (blocks.some((block) => block.type === "tool_use") ? "tool_use" : "end_turn"),
                        usage: { input_tokens: 100, output_tokens: 20, cache_read_input_tokens: 0 },
                    };
                    return {
                        async *[Symbol.asyncIterator]() {
                            for (const [index, block] of blocks.entries()) {
                                if (options?.signal?.aborted) throw new Anthropic.APIUserAbortError();
                                yield { type: "content_block_start", index, content_block: block.type === "text" ? { type: "text", text: "" } : block };
                                if (block.type === "text") {
                                    // Text arrives in pieces
                                    for (const piece of block.text.match(/.{1,12}/gs)) {
                                        yield { type: "content_block_delta", index, delta: { type: "text_delta", text: piece } };
                                    }
                                }
                            }
                        },
                        finalMessage: async () => message,
                    };
                },
            },
        },
    };
    return client;
};

const text = (value) => ({ type: "text", text: value });
const search = (input) => ({ type: "tool_use", name: "search_products", input });
const show = (ids) => ({ type: "tool_use", name: "show_products", input: { product_ids: ids } });

// Reads a server-sent event stream into [{ event, data }]
const events = (body) =>
    body
        .split("\n\n")
        .filter(Boolean)
        .map((chunk) => {
            const event = chunk.match(/^event: (.*)$/m)?.[1];
            const data = JSON.parse(chunk.match(/^data: (.*)$/m)?.[1] ?? "{}");
            return { event, data };
        });

const chat = (messages, token) => {
    const request = api().post("/api/stylist/chat").buffer(true).parse((res, done) => {
        let body = "";
        res.on("data", (chunk) => { body += chunk; });
        res.on("end", () => done(null, body));
    });
    if (token) request.set("token", token);
    return request.send({ messages });
};

const ask = (content) => [{ role: "user", content }];

const toolResults = (request) => request.messages.at(-1).content.filter((block) => block.type === "tool_result");

const catalogue = async () => ({
    shirt: await createProduct({ name: "Linen Shirt", category: "Men", subCategory: "Topwear", price: 900, color: "White", material: "Linen" }),
    jeans: await createProduct({ name: "Straight Jeans", category: "Men", subCategory: "Bottomwear", price: 1400, sizes: [{ size: "M", stock: 0 }, { size: "L", stock: 4 }] }),
    gone: await createProduct({ name: "Sold Out Tee", category: "Men", subCategory: "Topwear", price: 400, sizes: [{ size: "M", stock: 0 }] }),
    dress: await createProduct({ name: "Summer Dress", category: "Women", subCategory: "Topwear", price: 1200 }),
});

// Each test starts with the stylist off, whatever the developer's own environment says
const reset = () => {
    setStylistClient(null);
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_AUTH_TOKEN;
    delete process.env.STYLIST_ENABLED;
};
beforeEach(reset);
afterEach(reset);

describe("stylist availability", () => {
    it("is off without an API key, and says so", async () => {
        expect((await api().get("/api/stylist/status")).body).toEqual({ success: true, enabled: false });
        const res = await api().post("/api/stylist/chat").send({ messages: ask("Hi") });
        expect(res.body).toEqual({ success: false, message: "The stylist isn't available right now." });
    });

    it("is on with a key, and can be switched off", async () => {
        process.env.ANTHROPIC_API_KEY = "sk-test";
        expect((await api().get("/api/stylist/status")).body.enabled).toBe(true);
        process.env.STYLIST_ENABLED = "false";
        expect((await api().get("/api/stylist/status")).body.enabled).toBe(false);
    });
});

describe("stylist chat", () => {
    it("searches, shows cards and answers, streaming each step", async () => {
        const { shirt, jeans } = await catalogue();
        const client = fakeClient([
            { blocks: [search({ category: "Men", size: "L", max_price: 1500 })] },
            { blocks: [show([String(shirt._id), String(jeans._id)])] },
            { blocks: [text("The Linen Shirt and Straight Jeans would look sharp together for a summer lunch.")] },
        ]);
        setStylistClient(client);

        const res = await chat(ask("Something for a summer lunch, size L, under 1500"));
        expect(res.headers["content-type"]).toMatch(/text\/event-stream/);
        const stream = events(res.body);
        expect(stream.map((item) => item.event)).toEqual(expect.arrayContaining(["status", "products", "text", "done"]));
        expect(stream.at(-1).event).toBe("done");

        // Cards are real products, with only the sizes in stock
        const cards = stream.find((item) => item.event === "products").data.products;
        expect(cards.map((card) => card.name)).toEqual(["Linen Shirt", "Straight Jeans"]);
        expect(cards[1]).toMatchObject({ price: 1400, sizes: ["L"] });
        expect(cards[0].image).toMatch(/^https:/);

        const reply = stream.filter((item) => item.event === "text").map((item) => item.data.text).join("");
        expect(reply).toBe("The Linen Shirt and Straight Jeans would look sharp together for a summer lunch.");

        // The search honoured every filter and left out the sold-out tee and the dress
        const found = JSON.parse(toolResults(client.requests[1])[0].content);
        expect(found.map((product) => product.name).sort()).toEqual(["Linen Shirt", "Straight Jeans"]);
        expect(found.find((product) => product.name === "Straight Jeans").sizes_in_stock).toEqual(["L"]);
    });

    it("asks Claude Opus 5.5 at low effort, with refusal fallbacks and caching", async () => {
        const client = fakeClient([{ blocks: [text("Hello! What are you shopping for?")] }]);
        setStylistClient(client);
        await chat(ask("Hi"));
        const [request] = client.requests;
        expect(request).toMatchObject({
            model: "claude-opus-5-5",
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
            output_config: { effort: "low" },
            cache_control: { type: "ephemeral" },
        });
        expect(request.thinking).toBeUndefined();
        expect(request.tools.map((tool) => tool.name)).toEqual(["search_products", "show_products"]);
        expect(request.system).toMatch(/only suggest products it returned/);
        expect(request.signal).toBeInstanceOf(AbortSignal);
    });

    it("searches by words across names, colours and materials", async () => {
        await catalogue();
        const client = fakeClient([{ blocks: [search({ query: "linen" })] }, { blocks: [text("Found one.")] }]);
        setStylistClient(client);
        await chat(ask("Anything in linen?"));
        const found = JSON.parse(toolResults(client.requests[1])[0].content);
        expect(found.map((product) => product.name)).toEqual(["Linen Shirt"]);
    });

    it("refuses cards for made-up or sold-out products", async () => {
        const { gone } = await catalogue();
        const client = fakeClient([
            { blocks: [show(["0123456789abcdef01234567", String(gone._id), "not-an-id"])] },
            { blocks: [text("Sorry, let me look again.")] },
        ]);
        setStylistClient(client);
        const stream = events((await chat(ask("Show me tees"))).body);
        expect(stream.some((item) => item.event === "products")).toBe(false);
        const [result] = toolResults(client.requests[1]);
        expect(result).toMatchObject({ is_error: true });
        expect(result.content).toMatch(/Use ids from search_products/);
    });

    it("rejects tool input that doesn't fit the schema", async () => {
        const client = fakeClient([{ blocks: [search({ size: "Huge", max_price: -5 })] }, { blocks: [text("Let me try that differently.")] }]);
        setStylistClient(client);
        await chat(ask("Big sizes"));
        expect(toolResults(client.requests[1])[0]).toMatchObject({ is_error: true });
    });

    it("tells the model which cards it showed before, with names from the database", async () => {
        const { shirt } = await catalogue();
        const client = fakeClient([{ blocks: [text("It's made of linen.")] }]);
        setStylistClient(client);
        await chat([
            { role: "user", content: "A shirt please" },
            { role: "assistant", content: "Here's one I like.", products: [String(shirt._id)] },
            { role: "user", content: "What is it made of?" },
        ]);
        expect(client.requests[0].messages[1]).toEqual({
            role: "assistant",
            content: `Here's one I like.\n\n[Cards shown with this reply: Linen Shirt (id ${shirt._id})]`,
        });
    });

    it("sends only the latest part of a long chat, starting with the shopper", async () => {
        const client = fakeClient([{ blocks: [text("Sure.")] }]);
        setStylistClient(client);
        const long = Array.from({ length: 25 }, (_, index) => ({ role: index % 2 ? "assistant" : "user", content: `message ${index}` }));
        await chat(long);
        const sent = client.requests[0].messages;
        expect(sent.length).toBeLessThanOrEqual(20);
        expect(sent[0]).toEqual({ role: "user", content: "message 6" });
        expect(sent.at(-1)).toEqual({ role: "user", content: "message 24" });
    });

    it("starts text from a later round on a new paragraph", async () => {
        const { shirt } = await catalogue();
        setStylistClient(fakeClient([
            { blocks: [text("Let me look."), search({ query: "shirt" })] },
            { blocks: [show([String(shirt._id)])] },
            { blocks: [text("This one is lovely.")] },
        ]));
        const stream = events((await chat(ask("A shirt"))).body);
        const reply = stream.filter((item) => item.event === "text").map((item) => item.data.text).join("");
        expect(reply).toBe("Let me look.\n\nThis one is lovely.");
    });

    it("answers politely when the model declines", async () => {
        setStylistClient(fakeClient([{ blocks: [], stop_reason: "refusal" }]));
        const stream = events((await chat(ask("Something off-topic"))).body);
        expect(stream.find((item) => item.event === "text").data.text).toMatch(/Ask me about clothes, sizes or outfits/);
        expect(stream.at(-1).event).toBe("done");
    });

    it("stops after a few rounds of searching", async () => {
        const client = fakeClient([{ blocks: [search({ query: "anything" })] }]);
        setStylistClient(client);
        const stream = events((await chat(ask("Everything"))).body);
        expect(client.requests).toHaveLength(6);
        expect(stream.find((item) => item.event === "text").data.text).toMatch(/Tell me more/);
        expect(stream.at(-1).event).toBe("done");
    });

    it("doesn't run a tool call that was cut off", async () => {
        const client = fakeClient([{ blocks: [search({ query: "sh" })], stop_reason: "max_tokens" }]);
        setStylistClient(client);
        const stream = events((await chat(ask("Shirts"))).body);
        expect(client.requests).toHaveLength(1);
        expect(stream.at(-1)).toEqual({ event: "error", data: { message: "The stylist couldn't finish that answer. Try asking more simply." } });
    });

    it("turns API failures into plain messages", async () => {
        setStylistClient(fakeClient([new Anthropic.RateLimitError(429, {}, "rate limited", new Headers())]));
        let stream = events((await chat(ask("Hi"))).body);
        expect(stream.at(-1)).toEqual({ event: "error", data: { message: "Lots of people are asking the stylist right now. Try again in a minute." } });

        setStylistClient(fakeClient([new Anthropic.AuthenticationError(401, {}, "bad key", new Headers())]));
        stream = events((await chat(ask("Hi"))).body);
        expect(stream.at(-1).data.message).toBe("The stylist isn't available right now.");

        setStylistClient(fakeClient([new Error("socket hang up")]));
        stream = events((await chat(ask("Hi"))).body);
        expect(stream.at(-1).data.message).toBe("The stylist couldn't answer just now. Try again.");
    });

    it("checks the conversation it is sent", async () => {
        setStylistClient(fakeClient([{ blocks: [text("Hi")] }]));
        const endsWithReply = await api().post("/api/stylist/chat").send({ messages: [{ role: "user", content: "Hi" }, { role: "assistant", content: "Hello" }] });
        expect(endsWithReply.body).toEqual({ success: false, message: "messages: The conversation must start and end with a message from the shopper" });
        const missing = await api().post("/api/stylist/chat").send({});
        expect(missing.status).toBe(200);
        expect(missing.body).toMatchObject({ success: false });
        expect(missing.body.message).toMatch(/^messages:/);
        const tooLong = await api().post("/api/stylist/chat").send({ messages: ask("x".repeat(1001)) });
        expect(tooLong.body.message).toBe("messages: Messages can be up to 1000 characters");
        const empty = await api().post("/api/stylist/chat").send({ messages: [] });
        expect(empty.status).toBe(200);
        expect(empty.body.success).toBe(false);
    });

    it("limits how many messages a shopper can send in an hour", async () => {
        setStylistClient(fakeClient([{ blocks: [text("Sure.")] }]));
        const shopper = await registerUser();
        for (let sent = 0; sent < 30; sent += 1) {
            expect((await chat(ask("Hi"), shopper.token)).headers["content-type"]).toMatch(/event-stream/);
        }
        const refused = await api().post("/api/stylist/chat").set("token", shopper.token).send({ messages: ask("Hi") });
        expect(refused.body).toEqual({ success: false, message: "You've sent a lot of messages to the stylist. Try again in 60 minutes." });
        // Another shopper isn't affected
        const other = await registerUser();
        expect((await chat(ask("Hi"), other.token)).headers["content-type"]).toMatch(/event-stream/);
    });
});

describe("rate limiter", () => {
    it("allows a set number of uses per window, then frees them up", () => {
        const limit = createRateLimit({ limit: 2, windowMs: 1000 });
        expect(limit("a", 0).ok).toBe(true);
        expect(limit("a", 100).ok).toBe(true);
        expect(limit("a", 200)).toEqual({ ok: false, retryAfterSeconds: 1 });
        expect(limit("b", 200).ok).toBe(true);
        expect(limit("a", 1001).ok).toBe(true);
    });
});
