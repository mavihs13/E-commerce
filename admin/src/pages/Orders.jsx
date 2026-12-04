import React, { useCallback, useEffect, useId, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import PageHeader from "../components/PageHeader";
import Pager from "../components/Pager";
import { SearchIcon } from "../components/Icons";
import { PaymentPill, RefundInfo, StatusBadge, OrderItems } from "../components/OrderParts";
import { METHODS, awaitingPayment, needsAction } from "../utils/orders";
import { apiError } from "../utils/apiError";
import { adminPost, countsChanged } from "../utils/api";
import { money, when, orderNumber, plural } from "../utils/format";
import { useOnOrderChange } from "../utils/live";

// The delivery steps the admin moves orders through. Cancelling and returns have their own buttons.
const STEPS = ["Order Placed", "Packing", "Shipped", "Out for delivery", "Delivered"];

const PAGE_SIZE = 20;

// The lists, as the API names them
const VIEWS = [
  ["all", "All"],
  ["action", "Needs action"],
  ["toship", "To ship"],
  ["active", "In progress"],
  ["unpaid", "Awaiting payment"],
  ["closed", "Cancelled & returned"],
];
const VIEW_NAMES = VIEWS.map(([name]) => name);

const EMPTY_TEXT = {
  all: "New orders show up here as soon as they're placed.",
  action: "No returns or refunds are waiting for you.",
  toship: "Everything paid for has been sent.",
  active: "No orders are on their way right now.",
  unpaid: "No online orders are waiting for payment.",
  closed: "No orders have been cancelled or returned.",
};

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
    <article className={`card overflow-hidden ${needsAction(order) ? "ring-2 ring-amber-300" : ""}`} aria-label={`Order ${orderNumber(order)}`}>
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
          {plural(order.items.length, "item")} · {method} ·{" "}
          <span className="font-semibold text-ink text-base">{money(order.amount)}</span>
        </p>
      </header>

      <div className="grid gap-6 p-5 md:grid-cols-[1.5fr_1fr] lg:grid-cols-[1.5fr_1fr_1.15fr] text-sm">
        <OrderItems items={order.items} />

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
            <StatusBadge status={unpaid && order.status !== "Cancelled" ? "Awaiting payment" : order.status} className="self-start text-sm px-3 py-1" />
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
  const [params, setParams] = useSearchParams();
  const view = VIEW_NAMES.includes(params.get("view")) ? params.get("view") : "all";
  const q = params.get("q") || "";
  const method = params.get("method") || "";
  const from = params.get("from") || "";
  const to = params.get("to") || "";
  const page = Math.max(1, Number(params.get("page")) || 1);

  const [result, setResult] = useState(null);
  const fieldId = useId();
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(q);
  // When the search in the address changes (Back, or a link), the box follows it
  const [shownQ, setShownQ] = useState(q);
  if (q !== shownQ) {
    setShownQ(q);
    setSearch(q);
  }

  // Changes some of the filters. Any change but the page goes back to page 1.
  const update = useCallback((changes) => {
    // Built from the address itself: two quick changes (from, then until) would
    // otherwise both start from the same old filters and the first would be lost
    setParams(() => {
      const next = new URLSearchParams(window.location.search);
      for (const [name, value] of Object.entries(changes)) {
        if (value && !(name === "view" && value === "all") && !(name === "page" && value === 1)) next.set(name, value);
        else next.delete(name);
      }
      if (!("page" in changes)) next.delete("page");
      return next;
    });
  }, [setParams]);

  // Search once typing pauses
  useEffect(() => {
    if (search.trim() === q) return undefined;
    const timer = setTimeout(() => update({ q: search.trim() }), 350);
    return () => clearTimeout(timer);
  }, [search, q, update]);

  // quiet: a live refresh, which updates the list in place without dimming it
  const fetchOrders = useCallback(async ({ quiet = false } = {}) => {
    if (!token) return;
    if (!quiet) setLoading(true);
    try {
      const body = { view, page, limit: PAGE_SIZE };
      if (q) body.q = q;
      if (method) body.method = method;
      if (from) body.from = from;
      if (to) body.to = to;
      const data = await adminPost("/api/order/list", body, token);
      // A page left empty (its last order moved to another list) steps back one
      if (data.success && data.orders.length === 0 && page > 1) update({ page: page - 1 });
      else if (data.success) setResult(data);
      else toast.error(data.message);
    } catch (error) {
      toast.error(apiError(error));
    } finally {
      setLoading(false);
    }
  }, [token, view, page, q, method, from, to, update]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  // New orders and changes made elsewhere (a customer cancelling, a payment arriving) show up as they happen
  useOnOrderChange(() => fetchOrders({ quiet: true }));

  // Sends an order action, shows the answer and reloads the list. Returns whether it worked.
  const call = async (path, body) => {
    try {
      const data = await adminPost(`/api/order/${path}`, body, token);
      if (data.success) {
        if (path !== "status") toast.success(data.message);
      } else {
        toast.error(data.message);
      }
      await fetchOrders();
      countsChanged();
      return data.success;
    } catch (error) {
      toast.error(apiError(error));
      return false;
    }
  };

  const counts = result?.counts;
  const filtered = Boolean(q || method || from || to);
  const orders = result?.orders ?? [];
  const note = !result ? "Loading…" : filtered ? `${plural(counts.all, "order")} match` : plural(counts.all, "order");

  return (
    <div>
      <PageHeader title="Orders" note={note} />

      <div className="flex flex-wrap gap-2 mb-4" role="group" aria-label="Show orders">
        {VIEWS.map(([key, label]) => {
          const count = counts?.[key];
          const highlight = key === "action" || key === "toship";
          return (
            <button
              key={key}
              type="button"
              aria-pressed={view === key}
              onClick={() => update({ view: key })}
              className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium cursor-pointer transition-colors ${view === key ? "bg-ink text-paper border-ink" : "bg-white border-gray-300 hover:border-ink"}`}
            >
              {label}
              {key !== "all" && count > 0 && (
                <span className={`min-w-5 h-5 px-1.5 rounded-full text-[11px] leading-5 font-semibold ${view === key ? "bg-paper text-ink" : highlight ? "bg-accent text-white" : "bg-gray-100 text-gray-700"}`}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="card p-3 sm:p-4 mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_11rem_10rem_10rem_auto] items-end">
        <div className="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-1">
          <label htmlFor={`${fieldId}-q`} className="label">Search</label>
          <span className="relative">
            <SearchIcon className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
            <input id={`${fieldId}-q`} type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Order number, name, email or phone" className="field pl-10" />
          </span>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${fieldId}-method`} className="label">Payment</label>
          <select id={`${fieldId}-method`} value={method} onChange={(e) => update({ method: e.target.value })} className="field cursor-pointer">
            <option value="">Any payment</option>
            {Object.entries(METHODS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${fieldId}-from`} className="label">Placed from</label>
          <input id={`${fieldId}-from`} type="date" value={from} max={to || undefined} onChange={(e) => update({ from: e.target.value })} className="field" />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${fieldId}-to`} className="label">Placed until</label>
          <input id={`${fieldId}-to`} type="date" value={to} min={from || undefined} onChange={(e) => update({ to: e.target.value })} className="field" />
        </div>
        <button
          type="button"
          disabled={!filtered}
          onClick={() => { setSearch(""); update({ q: "", method: "", from: "", to: "" }); }}
          className="btn btn-ghost btn-sm h-[42px]"
        >
          Clear filters
        </button>
      </div>

      {!result && loading && <p className="py-16 text-center text-muted">Loading orders…</p>}
      {result && orders.length === 0 && !loading && (
        <div className="card py-16 px-6 text-center">
          <p className="font-display text-2xl mb-2">{filtered ? "No orders match" : view === "all" ? "No orders yet" : "Nothing here"}</p>
          <p className="text-sm text-muted">{filtered ? "Try another search, payment method or dates." : EMPTY_TEXT[view]}</p>
        </div>
      )}

      {/* While a new page loads, the old one stays, faded */}
      <div className={`flex flex-col gap-4 transition-opacity ${loading && result ? "opacity-60" : ""}`} aria-busy={loading}>
        {orders.map((order) => <OrderRow key={order._id} order={order} call={call} />)}
      </div>

      {result && <Pager page={result.page} pages={result.pages} onChange={(next) => { update({ page: next }); window.scrollTo({ top: 0 }); }} />}
    </div>
  );
};

export default Orders;
