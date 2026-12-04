import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { api, createProduct, registerUser } from "./helpers.js";
import { setStylistClient } from "../controllers/stylistController.js";
import { createRateLimit } from "../utils/rateLimit.js";

// A stand-in for the Gemini client. Each call to generateContentStream plays the next scripted
// reply: a list of text and tool_use blocks, with an optional stop reason. Requests are kept.
const fakeClient = (script) => {
    const requests = [];
    let round = 0;
    const client = {
        requests,
        models: {
            generateContentStream: async (params) => {
                requests.push({ ...params, contents: structuredClone(params.contents) });
                const step = script[Math.min(round++, script.length - 1)];
                if (step instanceof Error) {
                    return {
                        [Symbol.asyncIterator]: () => ({
                            next: async () => { throw step; },
                        }),
                    };
                }

                const blocks = step.blocks.map((block, index) =>
                    block.type === "tool_use"
                        ? { functionCall: { id: `tool_${round}_${index}`, name: block.name, args: block.input } }
                        : { text: block.text },
                );
                const finishReason = step.finishReason || (
                    step.stop_reason === "refusal" ? "SAFETY" :
                        step.stop_reason === "max_tokens" ? "MAX_TOKENS" : "STOP"
                );
                return (async function* () {
                    for (const block of blocks) {
                        if (block.functionCall) {
                            yield { candidates: [{ content: { parts: [block] } }] };
                        } else {
                            for (const piece of block.text.match(/.{1,12}/gs) || []) {
                                if (params.config.abortSignal?.aborted) throw Object.assign(new Error("aborted"), { name: "AbortError" });
                                yield { candidates: [{ content: { parts: [{ text: piece }] } }] };
                            }
                        }
                    }
                    yield { candidates: [{ finishReason }], usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 20 } };
                })();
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

const toolResults = (request) => (request.contents.at(-1).parts || [])
    .map((part) => part.functionResponse?.response)
    .filter(Boolean)
    .map((response) => ({
        content: response.output ?? response.error,
        is_error: Boolean(response.error),
    }));

const catalogue = async () => ({
    shirt: await createProduct({ name: "Linen Shirt", category: "Men", subCategory: "Topwear", price: 900, color: "White", material: "Linen" }),
    jeans: await createProduct({ name: "Straight Jeans", category: "Men", subCategory: "Bottomwear", price: 1400, sizes: [{ size: "M", stock: 0 }, { size: "L", stock: 4 }] }),
    gone: await createProduct({ name: "Sold Out Tee", category: "Men", subCategory: "Topwear", price: 400, sizes: [{ size: "M", stock: 0 }] }),
    dress: await createProduct({ name: "Summer Dress", category: "Women", subCategory: "Topwear", price: 1200 }),
});

// Each test starts with the stylist off, whatever the developer's own environment says
const reset = () => {
    setStylistClient(null);
    delete process.env.GOOGLE_API_KEY;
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
        process.env.GOOGLE_API_KEY = "test-google-key";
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

    it("uses the configured Gemini model, system prompt, and read-only tools", async () => {
        const client = fakeClient([{ blocks: [text("Hello! What are you shopping for?")] }]);
        setStylistClient(client);
        await chat(ask("Hi"));
        const [request] = client.requests;
        expect(request.model).toBe("gemini-3.8-flash");
        expect(request.config.tools[0].functionDeclarations.map((tool) => tool.name)).toEqual(["search_products", "show_products"]);
        expect(request.config.systemInstruction).toMatch(/only suggest products it returned/);
        expect(request.config.abortSignal).toBeInstanceOf(AbortSignal);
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
        expect(client.requests[0].contents[1]).toEqual({
            role: "model",
            parts: [{ text: `Here's one I like.\n\n[Cards shown with this reply: Linen Shirt (id ${shirt._id})]` }],
        });
    });

    it("sends only the latest part of a long chat, starting with the shopper", async () => {
        const client = fakeClient([{ blocks: [text("Sure.")] }]);
        setStylistClient(client);
        const long = Array.from({ length: 25 }, (_, index) => ({ role: index % 2 ? "assistant" : "user", content: `message ${index}` }));
        await chat(long);
        const sent = client.requests[0].contents;
        expect(sent.length).toBeLessThanOrEqual(20);
        expect(sent[0]).toEqual({ role: "user", parts: [{ text: "message 6" }] });
        expect(sent.at(-1)).toEqual({ role: "user", parts: [{ text: "message 24" }] });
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
        setStylistClient(fakeClient([Object.assign(new Error("rate limited"), { status: 429 })]));
        let stream = events((await chat(ask("Hi"))).body);
        expect(stream.at(-1)).toEqual({ event: "error", data: { message: "Lots of people are asking the stylist right now. Try again in a minute." } });

        setStylistClient(fakeClient([Object.assign(new Error("bad key"), { status: 401 })]));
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
