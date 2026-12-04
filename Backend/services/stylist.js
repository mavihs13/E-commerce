import { z } from "zod";
import productModel from "../models/productModel.js";
import { escapeRegex } from "../utils/escapeRegex.js";

// The shop's AI stylist: a chat that finds clothes in this store's catalogue and shows them
// as product cards. Gemini answers; two tools give it read-only access to the catalogue.
//
// Settings: GOOGLE_API_KEY turns it on. STYLIST_ENABLED=false turns it off;
// STYLIST_MODEL overrides the default model.

export const STYLIST_MODEL = process.env.STYLIST_MODEL || "gemini-3.8-flash";
// Search, show, answer is three rounds; a few more allow a second search
const MAX_ROUNDS = 6;
const MAX_RESULTS = 8;
const MAX_CARDS = 4;

const CATEGORIES = ["Men", "Women", "Kids"];
const TYPES = ["Topwear", "Bottomwear", "Winterwear"];
const SIZES = ["XS", "S", "M", "L", "XL", "XXL", "XXXL"];

const SYSTEM = `You are the stylist for Z-Collections, an online clothing store in India for women, men and kids. You help shoppers find clothes in this store's catalogue and put outfits together.

How you work:
- Look things up with search_products before suggesting anything, and only suggest products it returned. Never invent products, prices, sizes, discounts or delivery promises.
- When you suggest products, call show_products with their ids so the shopper sees them as cards they can open. Show at most ${MAX_CARDS} at a time, then write your reply.
- Prices are in Indian rupees (₹). Keep to the shopper's budget and size, and only suggest sizes that are in stock.
- Write two to four short, warm sentences in plain text: no headings, lists or markdown. Refer to products by name. The cards already show price and sizes, so mention them only when it helps.
- If nothing fits, say so and offer the closest alternative or a different idea.
- You can't see the shopper's orders or account. For orders, returns, payments or delivery, point them to the Orders page or the Contact page.
- Stay on clothing and this store, and politely decline anything else.

Store facts you can rely on: returns are accepted within 7 days of delivery; shoppers can pay by UPI, card, wallet or cash on delivery.`;

const TOOLS = [
    {
        name: "search_products",
        description:
            "Search this store's catalogue. Returns up to 8 products that are in stock, with their id, name, category, type, price in rupees, sizes in stock, colour, material, fit, occasion and rating. Combine filters to narrow down; leave out any you don't need. Search again with different words if the first try finds nothing suitable.",
        input_schema: {
            type: "object",
            properties: {
                query: { type: "string", description: "Words to look for in names and descriptions, e.g. \"denim jacket\" or \"cotton\". Leave out to browse by filters only." },
                category: { type: "string", enum: CATEGORIES, description: "Who it's for" },
                type: { type: "string", enum: TYPES, description: "Topwear (shirts, tops, t-shirts), Bottomwear (trousers, jeans, skirts) or Winterwear (jackets, sweaters)" },
                size: { type: "string", enum: SIZES, description: "Only products with this size in stock" },
                max_price: { type: "number", description: "Highest price in rupees" },
                min_price: { type: "number", description: "Lowest price in rupees" },
                sort: { type: "string", enum: ["best_match", "price_low", "price_high", "top_rated", "newest"] },
            },
            additionalProperties: false,
        },
    },
    {
        name: "show_products",
        description:
            "Show products to the shopper as cards with a photo, price and link, in the order given. Use ids from search_products. Call it once per reply, before writing your answer.",
        input_schema: {
            type: "object",
            properties: {
                product_ids: { type: "array", items: { type: "string" }, minItems: 1, maxItems: MAX_CARDS },
            },
            required: ["product_ids"],
            additionalProperties: false,
        },
    },
];

const GEMINI_TOOLS = [{
    functionDeclarations: TOOLS.map(({ name, description, input_schema }) => ({
        name,
        description,
        parametersJsonSchema: input_schema,
    })),
}];

// The model's tool inputs are checked before anything runs
const searchInput = z.object({
    query: z.string().trim().max(100).optional(),
    category: z.enum(CATEGORIES).optional(),
    type: z.enum(TYPES).optional(),
    size: z.enum(SIZES).optional(),
    max_price: z.number().nonnegative().optional(),
    min_price: z.number().nonnegative().optional(),
    sort: z.enum(["best_match", "price_low", "price_high", "top_rated", "newest"]).optional(),
});
const showInput = z.object({ product_ids: z.array(z.string()).min(1).max(MAX_CARDS) });

const SORTS = {
    price_low: { price: 1, _id: 1 },
    price_high: { price: -1, _id: 1 },
    top_rated: { ratingAvg: -1, ratingCount: -1, _id: 1 },
    newest: { date: -1, _id: 1 },
};

const inStock = (product) => product.sizes.filter((entry) => entry.stock > 0).map((entry) => entry.size);

const forModel = (product) => ({
    id: String(product._id),
    name: product.name,
    category: product.category,
    type: product.subCategory,
    price: product.price,
    sizes_in_stock: inStock(product),
    colour: product.color,
    material: product.material,
    fit: product.fit,
    occasion: product.occasion,
    rating: product.ratingCount ? `${product.ratingAvg.toFixed(1)} from ${product.ratingCount} reviews` : "no reviews yet",
    bestseller: Boolean(product.bestSeller),
});

// What the shopper's browser needs to draw a card
export const toCard = (product) => ({
    id: String(product._id),
    name: product.name,
    price: product.price,
    image: product.image?.[0],
    sizes: inStock(product),
    ratingAvg: product.ratingAvg ?? 0,
    ratingCount: product.ratingCount ?? 0,
});

export const searchProducts = async (input) => {
    const filter = {};
    if (input.category) filter.category = input.category;
    if (input.type) filter.subCategory = input.type;
    filter.sizes = input.size ? { $elemMatch: { size: input.size, stock: { $gt: 0 } } } : { $elemMatch: { stock: { $gt: 0 } } };
    if (input.max_price !== undefined || input.min_price !== undefined) {
        filter.price = {};
        if (input.min_price !== undefined) filter.price.$gte = input.min_price;
        if (input.max_price !== undefined) filter.price.$lte = input.max_price;
    }

    let order = SORTS[input.sort] || { bestSeller: -1, ratingAvg: -1, date: -1, _id: 1 };
    let query = filter;
    if (input.query) {
        // Whole words use the text index (best matches first); otherwise any word may match
        // the name, description, colour, material, fit or occasion
        const textFilter = { ...filter, $text: { $search: input.query } };
        if (await productModel.exists(textFilter)) {
            query = textFilter;
            if (!SORTS[input.sort]) order = { score: { $meta: "textScore" }, _id: 1 };
        } else {
            const words = input.query.split(/\s+/).filter((word) => word.length > 1).slice(0, 6);
            const fields = ["name", "description", "color", "material", "fit", "occasion"];
            if (words.length) {
                query = { ...filter, $or: words.flatMap((word) => fields.map((field) => ({ [field]: { $regex: escapeRegex(word), $options: "i" } }))) };
            }
        }
    }

    const products = await productModel.find(query).sort(order).limit(MAX_RESULTS).lean();
    return products.map(forModel);
};

// Looks up products by id, keeping the order given; unknown or sold-out ids are left out
export const findCards = async (ids) => {
    const valid = [...new Set(ids)].filter((id) => /^[a-f\d]{24}$/i.test(id));
    const products = await productModel.find({ _id: { $in: valid } }).lean();
    const byId = new Map(products.map((product) => [String(product._id), product]));
    return valid.map((id) => byId.get(id)).filter((product) => product && inStock(product).length > 0).map(toCard);
};

const runTool = async ({ name, input: rawInput }, send) => {
    if (name === "search_products") {
        const input = searchInput.safeParse(rawInput);
        if (!input.success) return { content: `Invalid search: ${input.error.issues[0].message}`, is_error: true };
        const results = await searchProducts(input.data);
        return { content: results.length ? JSON.stringify(results) : "No products in stock match. Try fewer filters or other words." };
    }
    if (name === "show_products") {
        const input = showInput.safeParse(rawInput);
        if (!input.success) return { content: `Invalid ids: ${input.error.issues[0].message}`, is_error: true };
        const cards = await findCards(input.data.product_ids);
        if (cards.length === 0) return { content: "None of those ids are products in stock. Use ids from search_products.", is_error: true };
        send("products", { products: cards });
        const missing = input.data.product_ids.length - cards.length;
        return { content: `Shown to the shopper: ${cards.map((card) => card.name).join("; ")}.${missing ? ` ${missing} id(s) were not found or are sold out and were left out.` : ""}` };
    }
    return { content: `Unknown tool ${name}`, is_error: true };
};

// Earlier replies carry the ids of the cards they showed, so the model can refer back to them
// ("the second one"). Names come from the database, not from the browser.
export const toApiMessages = async (messages) => {
    const ids = messages.flatMap((message) => message.products || []);
    const cards = ids.length ? await findCardsAnyStock(ids) : new Map();
    return messages.map((message) => {
        if (message.role === "user" || !message.products?.length) return { role: message.role, content: message.content };
        const shown = message.products.map((id) => cards.get(id)).filter(Boolean).map((card) => `${card.name} (id ${card.id})`);
        const note = shown.length ? `\n\n[Cards shown with this reply: ${shown.join("; ")}]` : "";
        return { role: "assistant", content: `${message.content}${note}` };
    });
};

const findCardsAnyStock = async (ids) => {
    const valid = [...new Set(ids)].filter((id) => /^[a-f\d]{24}$/i.test(id));
    const products = await productModel.find({ _id: { $in: valid } }, { name: 1 }).lean();
    return new Map(products.map((product) => [String(product._id), { id: String(product._id), name: product.name }]));
};

export class StylistError extends Error {}

// Friendly words for each kind of failure; only safe error metadata goes to the log
const failureMessage = (error) => {
    const code = String(error?.status ?? error?.code ?? "").toUpperCase();
    if (code === "429" || code.includes("RESOURCE_EXHAUSTED")) return "Lots of people are asking the stylist right now. Try again in a minute.";
    if (["401", "403"].includes(code) || code.includes("UNAUTHENTICATED") || code.includes("PERMISSION_DENIED")) {
        return "The stylist isn't available right now.";
    }
    if (error instanceof StylistError) return error.message;
    return "The stylist couldn't answer just now. Try again.";
};

// Runs one shopper message through the model, searching and showing products as it goes.
// send(event, data) streams to the browser: "status", "text", "products", then "done" or "error".
export const runStylist = async ({ client, messages, send, signal }) => {
    const conversation = (await toApiMessages(messages)).map((message) => ({
        role: message.role === "assistant" ? "model" : "user",
        parts: [{ text: message.content }],
    }));
    const usage = { input: 0, output: 0, cacheRead: 0, rounds: 0 };
    let wroteText = false;

    try {
        for (let round = 0; round < MAX_ROUNDS; round += 1) {
            usage.rounds += 1;
            const stream = await client.models.generateContentStream({
                model: STYLIST_MODEL,
                contents: conversation,
                config: {
                    abortSignal: signal,
                    maxOutputTokens: 4096,
                    systemInstruction: SYSTEM,
                    tools: GEMINI_TOOLS,
                },
            });
            let startedRound = false;
            let roundText = "";
            let finishReason = "";
            let blocked = false;
            const functionCalls = new Map();
            for await (const event of stream) {
                blocked ||= Boolean(event.promptFeedback?.blockReason);
                const candidate = event.candidates?.[0];
                if (candidate?.finishReason) finishReason = candidate.finishReason;
                for (const part of candidate?.content?.parts || []) {
                    if (part.text && !part.thought) {
                        const text = !startedRound && wroteText ? `\n\n${part.text}` : part.text;
                        startedRound = true;
                        wroteText = true;
                        roundText += part.text;
                        send("text", { text });
                    }
                    if (part.functionCall?.name) {
                        const call = part.functionCall;
                        const key = call.id || `${call.name}:${JSON.stringify(call.args || {})}`;
                        if (!functionCalls.has(key)) {
                            functionCalls.set(key, call);
                            send("status", { text: call.name === "search_products" ? "Looking through the shop…" : "Picking out the best ones…" });
                        }
                    }
                }
                if (event.usageMetadata) {
                    usage.input = event.usageMetadata.promptTokenCount ?? usage.input;
                    usage.output = event.usageMetadata.candidatesTokenCount ?? usage.output;
                    usage.cacheRead = event.usageMetadata.cachedContentTokenCount ?? usage.cacheRead;
                }
            }

            const toolCalls = [...functionCalls.values()];
            if (blocked || ["SAFETY", "BLOCKLIST", "PROHIBITED_CONTENT", "SPII"].includes(finishReason)) {
                if (!wroteText) send("text", { text: "I can't help with that one. Ask me about clothes, sizes or outfits from the shop." });
                break;
            }
            // A tool call cut off by the length limit may look complete; don't act on it
            if (finishReason === "MAX_TOKENS" && toolCalls.length > 0) {
                throw new StylistError("The stylist couldn't finish that answer. Try asking more simply.");
            }
            if (toolCalls.length === 0) break;

            conversation.push({
                role: "model",
                parts: [
                    ...(roundText ? [{ text: roundText }] : []),
                    ...toolCalls.map((call) => ({ functionCall: call })),
                ],
            });
            const results = [];
            for (const call of toolCalls) {
                const result = await runTool({ name: call.name, input: call.args || {} }, send);
                results.push({
                    functionResponse: {
                        name: call.name,
                        ...(call.id ? { id: call.id } : {}),
                        response: result.is_error ? { error: result.content } : { output: result.content },
                    },
                });
            }
            conversation.push({ role: "user", parts: results });

            if (round === MAX_ROUNDS - 1 && !wroteText) {
                send("text", { text: "I've found a few things above. Tell me more about what you're after and I'll narrow it down." });
            }
        }
        send("done", {});
    } catch (error) {
        if (signal?.aborted) return;
        console.log("Stylist failed:", { name: error?.name, status: error?.status, code: error?.code });
        send("error", { message: failureMessage(error) });
    } finally {
        console.log(`Stylist: ${usage.rounds} round(s), ${usage.input} input tokens (${usage.cacheRead} cached), ${usage.output} output tokens`);
    }
};
