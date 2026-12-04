// Dates as the store sees them. Daily sales are grouped by the store's calendar days,
// not UTC ones, so an order at 1am in India counts for that Indian day.
export const STORE_TIMEZONE = process.env.STORE_TIMEZONE || "Asia/Kolkata";

const DAY = 24 * 60 * 60 * 1000;

const formatters = new Map();
const formatter = (timeZone) => {
    if (!formatters.has(timeZone)) {
        formatters.set(timeZone, new Intl.DateTimeFormat("en-CA", {
            timeZone, year: "numeric", month: "2-digit", day: "2-digit",
            hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
        }));
    }
    return formatters.get(timeZone);
};

// The wall-clock parts of a moment in the time zone
const partsAt = (ms, timeZone) => {
    const parts = {};
    for (const { type, value } of formatter(timeZone).formatToParts(new Date(ms))) parts[type] = value;
    return parts;
};

// "2026-12-04": the store's calendar day for a moment
export const dayKey = (ms, timeZone = STORE_TIMEZONE) => {
    const { year, month, day } = partsAt(ms, timeZone);
    return `${year}-${month}-${day}`;
};

// How far the time zone is ahead of UTC at a moment, in ms
const offsetAt = (ms, timeZone) => {
    const p = partsAt(ms, timeZone);
    const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
    return asUtc - Math.floor(ms / 1000) * 1000;
};

// The moment the store's day "2026-12-04" begins
export const startOfDay = (key, timeZone = STORE_TIMEZONE) => {
    const midnightUtc = Date.parse(`${key}T00:00:00Z`);
    let start = midnightUtc - offsetAt(midnightUtc, timeZone);
    // Once more, in case the offset differs at the answer (daylight saving)
    start = midnightUtc - offsetAt(start, timeZone);
    return start;
};

// The day key a number of days before or after another
export const addDays = (key, days) => new Date(Date.parse(`${key}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);

// The keys of the last n days, oldest first, ending today
export const lastDays = (n, now = Date.now(), timeZone = STORE_TIMEZONE) => {
    const today = dayKey(now, timeZone);
    return Array.from({ length: n }, (_, index) => addDays(today, index - n + 1));
};
