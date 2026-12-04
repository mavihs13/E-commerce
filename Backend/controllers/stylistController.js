import Anthropic from "@anthropic-ai/sdk";
import { runStylist } from "../services/stylist.js";
import { checkUserToken } from "../middleware/auth.js";
import { createRateLimit } from "../utils/rateLimit.js";

// Only the latest part of a long chat is sent to the model
const KEEP_MESSAGES = 20;
const HOUR = 60 * 60 * 1000;
// Messages each shopper (or each address, for guests) can send per hour
const limiter = createRateLimit({ limit: Number(process.env.STYLIST_LIMIT) || 30, windowMs: HOUR });

let client = null;

// Tests and the demo server swap in a stand-in for the Claude client
export const setStylistClient = (replacement) => {
    client = replacement;
};

export const stylistEnabled = () =>
    process.env.STYLIST_ENABLED !== "false" &&
    Boolean(client || process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.STYLIST_ENABLED === "true");

const getClient = () => {
    client ??= new Anthropic();
    return client;
};

// Keeps the latest messages, starting from one of the shopper's
const recent = (messages) => {
    const kept = messages.slice(-KEEP_MESSAGES);
    while (kept.length && kept[0].role !== "user") kept.shift();
    return kept;
};

// The storefront only shows the stylist when it is switched on
export const stylistStatus = (req, res) => {
    res.json({ success: true, enabled: stylistEnabled() });
};

// Answers as a stream of server-sent events: status, text, products, then done or error
export const stylistChat = async (req, res) => {
    if (!stylistEnabled()) {
        return res.json({ success: false, message: "The stylist isn't available right now." });
    }

    // Signed-in shoppers are counted by account, guests by address
    const who = req.headers.token ? await checkUserToken(req.headers.token) : {};
    const allowed = limiter(who.userId ? `user:${who.userId}` : `ip:${req.ip}`);
    if (!allowed.ok) {
        const minutes = Math.max(1, Math.ceil(allowed.retryAfterSeconds / 60));
        return res.json({ success: false, message: `You've sent a lot of messages to the stylist. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.` });
    }

    res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        // Stops proxies such as nginx holding the stream back
        "X-Accel-Buffering": "no",
    });

    // The shopper closed the chat or left the page: stop paying for an answer nobody reads
    const controller = new AbortController();
    res.on("close", () => {
        if (!res.writableEnded) controller.abort();
    });
    const send = (event, data) => {
        if (!res.writableEnded && !res.destroyed) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    await runStylist({ client: getClient(), messages: recent(req.body.messages), send, signal: controller.signal });
    if (!res.writableEnded) res.end();
};
