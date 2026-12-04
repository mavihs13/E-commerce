// The steps an order goes through, in order. The admin moves orders along these.
export const FULFILMENT_STATUSES = ["Order Placed", "Packing", "Shipped", "Out for delivery", "Delivered"];

export const CANCELLED = "Cancelled";
export const RETURN_REQUESTED = "Return requested";
export const RETURNED = "Returned";

export const ORDER_STATUSES = [...FULFILMENT_STATUSES, CANCELLED, RETURN_REQUESTED, RETURNED];

// Customers can cancel until the order ships
export const CANCELLABLE_STATUSES = ["Order Placed", "Packing"];

// Days after delivery during which a return can be requested
export const RETURN_WINDOW_DAYS = 7;
const DAY = 24 * 60 * 60 * 1000;

// Online orders still waiting for payment are removed after this long
export const UNPAID_ORDER_LIFETIME = 30 * 60 * 1000;

// When the order reached a status, from its history. Orders from before v2 have no
// history, so "Order Placed" falls back to the order date.
export const reachedAt = (order, status) => {
    const entry = [...(order.statusHistory || [])].reverse().find((item) => item.status === status);
    if (entry) return new Date(entry.at);
    if (status === "Order Placed" && order.date) return new Date(order.date);
    return null;
};

// An online order that hasn't been paid yet. Cash on delivery orders are paid on delivery.
export const awaitingPayment = (order) => order.paymentMethod !== "COD" && !order.payment;

export const canCancel = (order) => CANCELLABLE_STATUSES.includes(order.status) && !awaitingPayment(order);

// The last day a return can be requested, or null if the order hasn't been delivered
export const returnDeadline = (order) => {
    const delivered = reachedAt(order, "Delivered");
    return delivered ? new Date(delivered.getTime() + RETURN_WINDOW_DAYS * DAY) : null;
};

export const canRequestReturn = (order, now = new Date()) => {
    if (order.status !== "Delivered" || order.returnRequest?.status) return false;
    const deadline = returnDeadline(order);
    return Boolean(deadline && now <= deadline);
};

export const historyEntry = (status, note) => ({ status, at: new Date(), ...(note ? { note } : {}) });
