// A small in-memory limiter: at most `limit` uses per key within a sliding window.
// Good enough for one server; several servers would need a shared store such as Redis.
export const createRateLimit = ({ limit, windowMs }) => {
    const uses = new Map();

    return (key, now = Date.now()) => {
        // Forget keys with no recent use, so the map doesn't grow without end
        if (uses.size > 10000) {
            for (const [stale, times] of uses) if (now - times.at(-1) >= windowMs) uses.delete(stale);
        }
        const recent = (uses.get(key) || []).filter((time) => now - time < windowMs);
        if (recent.length >= limit) {
            uses.set(key, recent);
            return { ok: false, retryAfterSeconds: Math.ceil((windowMs - (now - recent[0])) / 1000) };
        }
        recent.push(now);
        uses.set(key, recent);
        return { ok: true, remaining: limit - recent.length };
    };
};
