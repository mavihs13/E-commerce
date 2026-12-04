import orderModel from "../models/orderModel.js";
import { CANCELLED, RETURN_REQUESTED, RETURNED, FULFILMENT_STATUSES } from "../utils/orderStatus.js";
import { startOfDay, addDays } from "../utils/storeTime.js";
import { escapeRegex } from "../utils/escapeRegex.js";

// Queries for the admin's order lists, the returns queue and the dashboard

// Paid online, or cash on delivery (paid when it arrives)
export const GOING_AHEAD = { $or: [{ paymentMethod: "COD" }, { payment: true }] };
export const AWAITING_PAYMENT = { paymentMethod: { $ne: "COD" }, payment: false };

const REFUND_TO_SORT = { $or: [{ "refund.status": "failed" }, { "refund.method": "manual", "refund.status": "pending" }] };

// Each list the admin can open. sort is the order the list is shown in.
export const ORDER_VIEWS = {
    all: { filter: {} },
    // Returns to decide on and refunds that need the admin
    action: { filter: { $or: [{ status: RETURN_REQUESTED }, ...REFUND_TO_SORT.$or] } },
    // Orders to pack and send
    toship: { filter: { status: { $in: ["Order Placed", "Packing"] }, ...GOING_AHEAD } },
    active: { filter: { status: { $in: FULFILMENT_STATUSES.slice(0, 4) }, ...GOING_AHEAD } },
    unpaid: { filter: AWAITING_PAYMENT },
    closed: { filter: { status: { $in: [CANCELLED, RETURNED] } } },
    // The returns queue: oldest request first, so nobody waits longest
    returns: { filter: { status: RETURN_REQUESTED }, sort: { "returnRequest.requestedAt": 1, _id: 1 } },
    refunds: { filter: REFUND_TO_SORT, sort: { "refund.requestedAt": 1, _id: 1 } },
    decided: { filter: { "returnRequest.status": { $in: ["approved", "rejected"] } }, sort: { "returnRequest.decidedAt": -1, _id: -1 } },
};

// The views the orders page shows as filter buttons, with counts
export const COUNTED_VIEWS = ["all", "action", "toship", "active", "unpaid", "closed"];

const NEWEST = { date: -1, _id: -1 };


// Search by order number (the last characters of its id, as the admin shows it),
// or by the customer's name, email or phone. Every word has to match.
const searchFilter = (q) => {
    const words = q.replace(/^#/, "").split(/\s+/).filter(Boolean).slice(0, 5);
    if (!words.length) return null;

    const byCustomer = {
        $and: words.map((word) => {
            const pattern = new RegExp(escapeRegex(word), "i");
            return {
                $or: [
                    { "address.firstName": pattern }, { "address.lastName": pattern },
                    { "address.email": pattern }, { "address.phone": pattern },
                ],
            };
        }),
    };
    const [word] = words;
    if (words.length === 1 && /^[a-f\d]{4,24}$/i.test(word)) {
        const byNumber = { $expr: { $regexMatch: { input: { $toString: "$_id" }, regex: `${word}$`, options: "i" } } };
        return { $or: [byNumber, byCustomer] };
    }
    return byCustomer;
};

// The search, payment method and date boxes, which apply to every view
export const orderFilter = ({ q, method, from, to } = {}) => {
    const parts = [];
    const search = q && searchFilter(q);
    if (search) parts.push(search);
    if (method) parts.push({ paymentMethod: method });
    if (from || to) {
        const date = {};
        // Whole store days: from the start of "from" to the end of "to"
        if (from) date.$gte = startOfDay(from);
        if (to) date.$lt = startOfDay(addDays(to, 1));
        parts.push({ date });
    }
    return parts.length ? { $and: parts } : {};
};

const combine = (...filters) => {
    const used = filters.filter((filter) => Object.keys(filter).length);
    if (used.length <= 1) return used[0] || {};
    return { $and: used };
};

// One page of a view, with the number of orders in each counted view
export const listOrders = async ({ view = "all", page = 1, limit = 20, counts = true, ...boxes } = {}) => {
    const base = orderFilter(boxes);
    const { filter, sort = NEWEST } = ORDER_VIEWS[view];
    const query = combine(filter, base);

    const [orders, total, viewCounts] = await Promise.all([
        orderModel.find(query).sort(sort).skip((page - 1) * limit).limit(limit),
        orderModel.countDocuments(query),
        counts
            ? Promise.all(COUNTED_VIEWS.map((name) => orderModel.countDocuments(combine(ORDER_VIEWS[name].filter, base))))
            : null,
    ]);

    return {
        orders,
        total,
        page,
        pages: Math.max(1, Math.ceil(total / limit)),
        ...(viewCounts ? { counts: Object.fromEntries(COUNTED_VIEWS.map((name, index) => [name, viewCounts[index]])) } : {}),
    };
};

// What's waiting for the admin, shown as badges in the menu and on the dashboard
export const attentionCounts = async () => {
    const [returns, refunds, toShip] = await Promise.all([
        orderModel.countDocuments(ORDER_VIEWS.returns.filter),
        orderModel.countDocuments(ORDER_VIEWS.refunds.filter),
        orderModel.countDocuments(ORDER_VIEWS.toship.filter),
    ]);
    return { returns, refunds, toShip };
};
