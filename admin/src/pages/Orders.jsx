import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { backendUrl, currency } from "../App";
import { toast } from "react-toastify";
import PageHeader from "../components/PageHeader";
import { apiError } from "../utils/apiError";

// The delivery steps the admin moves orders through. Cancelling and returns have their own buttons.
const STEPS = ["Order Placed", "Packing", "Shipped", "Out for delivery", "Delivered"];

const BADGES = {
  Cancelled: "bg-red-50 text-red-700",
  "Return requested": "bg-amber-50 text-amber-800",
  Returned: "bg-gray-100 text-gray-700",
  Delivered: "bg-green-50 text-green-800",
};

const METHODS = { COD: "Cash on delivery", Stripe: "Card (Stripe)", Razorpay: "Razorpay" };

const awaitingPayment = (order) => order.paymentMethod !== "COD" && !order.payment;
const money = (amount) => `${currency}${Number(amount).toLocaleString("en-IN")}`;
const when = (value) => new Date(value).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const orderNumber = (order) => String(order._id).slice(-8).toUpperCase();

// Orders that need the admin to do something
const needsAction = (order) =>
  order.status === "Return requested" ||
  order.refund?.status === "failed" ||
  (order.refund?.method === "manual" && order.refund.status === "pending");

const FILTERS = {
  all: { label: "All", match: () => true },
  action: { label: "Needs action", match: needsAction },
  active: { label: "In progress", match: (order) => STEPS.slice(0, 4).includes(order.status) && !awaitingPayment(order) },
  unpaid: { label: "Awaiting payment", match: awaitingPayment },
  closed: { label: "Cancelled & returned", match: (order) => ["Cancelled", "Returned"].includes(order.status) },
};

function RefundInfo({ refund, onAction, busy }) {
  if (!refund) return null;
  const how = refund.method === "manual" ? "cash refund (pay the customer yourself)" : `${refund.method} refund`;
  const tone = refund.status === "failed" ? "bg-red-50 text-red-700" : refund.status === "processed" ? "bg-green-50 text-green-800" : "bg-amber-50 text-amber-800";
  return (
    <div className="rounded-xl bg-gray-50 p-3 text-xs flex flex-col gap-2">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-semibold text-ink">Refund {money(refund.amount)}</span>
        <span className="text-muted">{how}</span>
        <span className={`pill ${tone}`}>{refund.status}</span>
      </p>
      {refund.error && <p className="text-red-700">{refund.error}</p>}
      {refund.status === "failed" && (
        <button type="button" disabled={busy} onClick={onAction} className="btn btn-outline btn-sm self-start">
          Retry refund
        </button>
      )}
      {refund.method === "manual" && refund.status === "pending" && (
        <button type="button" disabled={busy} onClick={onAction} className="btn btn-outline btn-sm self-start">
          Mark as paid back
        </button>
      )}
    </div>
  );
}

function PaymentPill({ order }) {
  if (order.payment) return <span className="pill bg-green-50 text-green-800">Paid</span>;
  if (awaitingPayment(order)) return <span className="pill bg-amber-50 text-amber-800">Awaiting payment</span>;
  return <span className="pill bg-gray-100 text-gray-700">Pay on delivery</span>;
}

function OrderRow({ order, call }) {
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");

  const run = async (path, body) => {
    setBusy(true);
    const ok = await call(path, { orderId: order._id, ...body });
    setBusy(false);
    return ok;
  };

  const unpaid = awaitingPayment(order);
  const canMove = STEPS.includes(order.status) && !unpaid;
  const canCancel = STEPS.slice(0, 4).includes(order.status) && !unpaid;
  const request = order.returnRequest;
  const address = order.address;
  const method = METHODS[order.paymentMethod] || order.paymentMethod;

  return (
    <article className={`card overflow-hidden ${needsAction(order) ? "ring-2 ring-amber-300" : ""}`}>
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-4 bg-gray-50 border-b border-line text-sm">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <p className="font-semibold">#{orderNumber(order)}</p>
          <p className="text-muted">{when(order.date)}</p>
          <PaymentPill order={order} />
          {order.couponCode && (
            <span className="pill bg-accent-soft text-accent" title={`${money(order.discount)} off with code ${order.couponCode}`}>
              {order.couponCode} −{money(order.discount)}
            </span>
          )}
        </div>
        <p className="text-muted">
          {order.items.length} item{order.items.length === 1 ? "" : "s"} · {method} ·{" "}
          <span className="font-semibold text-ink text-base">{money(order.amount)}</span>
        </p>
      </header>

      <div className="grid gap-6 p-5 md:grid-cols-[1.5fr_1fr] lg:grid-cols-[1.5fr_1fr_1.15fr] text-sm">
        <ul className="flex flex-col gap-3">
          {order.items.map((item, index) => (
            <li className="flex items-center gap-3" key={index}>
              {item.image?.[0] ? (
                <img className="w-12 aspect-4/5 object-cover rounded-lg bg-gray-100 shrink-0" src={item.image[0]} alt="" />
              ) : (
                <span className="w-12 aspect-4/5 rounded-lg bg-gray-100 shrink-0" />
              )}
              <div className="min-w-0">
                <p className="font-medium leading-snug">{item.name}</p>
                <p className="text-xs text-muted mt-0.5">
                  Size {item.size} × {item.quantity}
                  {item.price ? ` · ${money(item.price)} each` : ""}
                </p>
              </div>
            </li>
          ))}
        </ul>

        <div className="text-gray-700 leading-relaxed">
          <p className="label mb-1.5">Deliver to</p>
          <p className="font-medium text-ink">{address.firstName} {address.lastName}</p>
          <p>{address.street}</p>
          <p>{address.city}, {address.state} {address.zipcode}</p>
          <p>{address.country}</p>
          <p className="mt-1">
            <a href={`tel:${address.phone}`} className="link">{address.phone}</a>
          </p>
          {address.email && <p className="break-all"><a href={`mailto:${address.email}`} className="link">{address.email}</a></p>}
        </div>

        <div className="flex flex-col gap-3 md:col-span-2 lg:col-span-1">
          <p className="label">Status</p>
          {canMove ? (
            <select
              aria-label={`Status of order ${orderNumber(order)}`}
              onChange={(event) => run("status", { status: event.target.value })}
              value={order.status}
              disabled={busy}
              className="field font-semibold cursor-pointer"
            >
              {STEPS.map((step) => <option key={step} value={step}>{step}</option>)}
            </select>
          ) : (
            <span className={`pill self-start text-sm px-3 py-1 ${BADGES[order.status] || "bg-gray-100 text-gray-700"}`}>
              {unpaid ? "Awaiting payment" : order.status}
            </span>
          )}

          {order.status === "Cancelled" && (
            <p className="text-xs text-muted">
              By {order.cancelledBy === "store" ? "the store" : "the customer"}
              {order.cancelReason && order.cancelReason !== "Cancelled by the customer" ? `: ${order.cancelReason}` : ""}
            </p>
          )}

          {request && (
            <div className="rounded-xl bg-amber-50 p-3 text-xs flex flex-col gap-1 text-amber-900">
              <p><span className="font-semibold">Return {request.status}</span> · {when(request.requestedAt)}</p>
              <p>Reason: {request.reason}</p>
              {request.note && <p>Note: {request.note}</p>}
            </div>
          )}

          {order.status === "Return requested" && (
            <div className="flex flex-col gap-2">
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note to the customer (optional)" aria-label="Note to the customer (optional)" maxLength={300} className="field" />
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy} onClick={() => run("return/decide", { approve: true, note })} className="btn btn-primary btn-sm">
                  Approve return
                </button>
                <button type="button" disabled={busy} onClick={() => run("return/decide", { approve: false, note })} className="btn btn-outline btn-sm">
                  Reject
                </button>
              </div>
            </div>
          )}

          <RefundInfo refund={order.refund} busy={busy} onAction={() => run("refund", {})} />

          {canCancel && !cancelling && (
            <button type="button" onClick={() => setCancelling(true)} className="self-start text-xs font-medium text-red-700 hover:underline underline-offset-4 py-1.5 cursor-pointer">
              Cancel order
            </button>
          )}
          {cancelling && (
            <form
              className="flex flex-col gap-2 rounded-xl border border-red-200 bg-red-50/50 p-3"
              onSubmit={async (event) => {
                event.preventDefault();
                if (await run("admin-cancel", { reason })) setCancelling(false);
              }}
            >
              <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason, shown to the customer" aria-label="Reason, shown to the customer" required maxLength={300} className="field" />
              <div className="flex flex-wrap gap-2">
                <button disabled={busy} className="btn btn-danger btn-sm">
                  {order.payment && order.paymentMethod !== "COD" ? "Cancel and refund" : "Cancel order"}
                </button>
                <button type="button" onClick={() => setCancelling(false)} className="btn btn-ghost btn-sm">Keep</button>
              </div>
            </form>
          )}

          {order.statusHistory?.length > 0 && (
            <details className="text-xs text-muted">
              <summary className="cursor-pointer py-1.5 font-medium hover:text-ink">History</summary>
              <ol className="mt-1 flex flex-col gap-1.5 border-l-2 border-line pl-3">
                {order.statusHistory.map((entry, index) => (
                  <li key={index}>
                    <span className="text-ink">{entry.status}</span> · {when(entry.at)}
                    {entry.note ? <span className="block">{entry.note}</span> : null}
                  </li>
                ))}
              </ol>
            </details>
          )}
        </div>
      </div>
    </article>
  );
}

const Orders = ({ token }) => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");

  const fetchAllOrders = useCallback(async () => {
    if (!token) return;
    try {
      const response = await axios.post(backendUrl + "/api/order/list", {}, { headers: { token } });
      if (response.data.success) {
        setOrders(response.data.orders);
      } else {
        toast.error(response.data.message);
      }
    } catch (error) {
      toast.error(apiError(error));
    } finally {
      setLoading(false);
    }
  }, [token]);

  // Sends an order action, shows the answer and reloads the list. Returns whether it worked.
  const call = async (path, body) => {
    try {
      const response = await axios.post(`${backendUrl}/api/order/${path}`, body, { headers: { token } });
      if (response.data.success) {
        if (path !== "status") toast.success(response.data.message);
      } else {
        toast.error(response.data.message);
      }
      await fetchAllOrders();
      return response.data.success;
    } catch (error) {
      toast.error(apiError(error));
      return false;
    }
  };

  useEffect(() => {
    fetchAllOrders();
  }, [fetchAllOrders]);

  const shown = orders.filter(FILTERS[filter].match);
  const actionCount = orders.filter(needsAction).length;

  return (
    <div>
      <PageHeader title="Orders" note={loading ? "Loading…" : `${orders.length} order${orders.length === 1 ? "" : "s"}`} />

      <div className="flex flex-wrap gap-2 mb-6" role="group" aria-label="Show orders">
        {Object.entries(FILTERS).map(([key, { label }]) => (
          <button
            key={key}
            type="button"
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium cursor-pointer transition-colors ${filter === key ? "bg-ink text-paper border-ink" : "bg-white border-gray-300 hover:border-ink"}`}
          >
            {label}
            {key === "action" && actionCount > 0 && (
              <span className={`min-w-5 h-5 px-1.5 rounded-full text-[11px] leading-5 font-semibold ${filter === key ? "bg-paper text-ink" : "bg-accent text-white"}`}>{actionCount}</span>
            )}
          </button>
        ))}
      </div>

      {loading && <p className="py-16 text-center text-muted">Loading orders…</p>}
      {!loading && shown.length === 0 && (
        <div className="card py-16 px-6 text-center">
          <p className="font-display text-2xl mb-2">{filter === "all" ? "No orders yet" : "Nothing here"}</p>
          <p className="text-sm text-muted">{filter === "all" ? "New orders show up here as soon as they're placed." : "No orders match this filter right now."}</p>
        </div>
      )}

      <div className="flex flex-col gap-4">
        {shown.map((order) => <OrderRow key={order._id} order={order} call={call} />)}
      </div>
    </div>
  );
};

export default Orders;
