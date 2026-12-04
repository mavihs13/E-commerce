import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { backendUrl, currency } from "../App";
import { toast } from "react-toastify";
import { assets } from "../assets/assets";
import { apiError } from "../utils/apiError";

// The delivery steps the admin moves orders through. Cancelling and returns have their own buttons.
const STEPS = ["Order Placed", "Packing", "Shipped", "Out for delivery", "Delivered"];

const BADGES = {
  Cancelled: "bg-red-50 text-red-700",
  "Return requested": "bg-amber-50 text-amber-800",
  Returned: "bg-gray-100 text-gray-700",
  Delivered: "bg-green-50 text-green-700",
};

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
  const tone = refund.status === "failed" ? "text-red-700" : refund.status === "processed" ? "text-green-700" : "text-amber-700";
  return (
    <div className="text-xs flex flex-col gap-1">
      <p>
        <span className="font-medium">Refund {money(refund.amount)}</span> · {how} · <span className={tone}>{refund.status}</span>
      </p>
      {refund.error && <p className="text-red-700">{refund.error}</p>}
      {refund.status === "failed" && (
        <button type="button" disabled={busy} onClick={onAction} className="self-start border border-gray-400 px-3 py-1 cursor-pointer hover:border-black disabled:opacity-50">
          Retry refund
        </button>
      )}
      {refund.method === "manual" && refund.status === "pending" && (
        <button type="button" disabled={busy} onClick={onAction} className="self-start border border-gray-400 px-3 py-1 cursor-pointer hover:border-black disabled:opacity-50">
          Mark as paid back
        </button>
      )}
    </div>
  );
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

  return (
    <div className="grid grid-cols-1 sm:grid-cols-[auto_2fr_1fr] lg:grid-cols-[auto_2fr_1fr_1fr_1.2fr] gap-4 items-start border-2 border-gray-200 bg-white p-5 md:p-6 text-xs sm:text-sm text-gray-700">
      <img className="w-12" src={assets.parcel_icon} alt="" />

      <div>
        <p className="font-medium text-gray-900 mb-1">#{orderNumber(order)}</p>
        {order.items.map((item, index) => (
          <p className="py-0.5" key={index}>
            {item.name} × {item.quantity} <span className="text-gray-500">({item.size})</span>
          </p>
        ))}
        <p className="mt-3 font-medium">{order.address.firstName} {order.address.lastName}</p>
        <p>{order.address.street}</p>
        <p>{order.address.city}, {order.address.state}, {order.address.country}, {order.address.zipcode}</p>
        <p>{order.address.phone}</p>
      </div>

      <div className="flex flex-col gap-1">
        <p>Items: {order.items.length}</p>
        <p>Method: {order.paymentMethod}</p>
        <p>
          Payment:{" "}
          {order.payment ? <span className="text-green-700">Done</span> : unpaid ? <span className="text-amber-700">Awaiting payment</span> : "On delivery"}
        </p>
        <p>Date: {new Date(order.date).toLocaleDateString()}</p>
      </div>

      <p className="text-sm sm:text-[15px] font-medium">{money(order.amount)}</p>

      <div className="flex flex-col gap-3">
        {canMove ? (
          <select
            aria-label={`Status of order ${orderNumber(order)}`}
            onChange={(event) => run("status", { status: event.target.value })}
            value={order.status}
            disabled={busy}
            className="p-2 font-semibold border border-gray-300 bg-white"
          >
            {STEPS.map((step) => <option key={step} value={step}>{step}</option>)}
          </select>
        ) : (
          <span className={`self-start px-2 py-1 font-semibold ${BADGES[order.status] || "bg-gray-100"}`}>
            {unpaid ? "Awaiting payment" : order.status}
          </span>
        )}

        {order.status === "Cancelled" && (
          <p className="text-xs">
            By {order.cancelledBy === "store" ? "the store" : "the customer"}
            {order.cancelReason && order.cancelReason !== "Cancelled by the customer" ? `: ${order.cancelReason}` : ""}
          </p>
        )}

        {request && (
          <div className="text-xs flex flex-col gap-1 border-l-2 border-amber-300 pl-2">
            <p><span className="font-medium">Return {request.status}</span> · {when(request.requestedAt)}</p>
            <p>Reason: {request.reason}</p>
            {request.note && <p>Note: {request.note}</p>}
          </div>
        )}

        {order.status === "Return requested" && (
          <div className="flex flex-col gap-2 text-xs">
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note to the customer (optional)" maxLength={300} className="border border-gray-300 px-2 py-1.5" />
            <div className="flex gap-2">
              <button type="button" disabled={busy} onClick={() => run("return/decide", { approve: true, note })} className="bg-black text-white px-3 py-1.5 cursor-pointer disabled:opacity-50">
                Approve return
              </button>
              <button type="button" disabled={busy} onClick={() => run("return/decide", { approve: false, note })} className="border border-gray-400 px-3 py-1.5 cursor-pointer disabled:opacity-50">
                Reject
              </button>
            </div>
          </div>
        )}

        <RefundInfo refund={order.refund} busy={busy} onAction={() => run("refund", {})} />

        {canCancel && !cancelling && (
          <button type="button" onClick={() => setCancelling(true)} className="self-start text-xs text-red-700 underline cursor-pointer">
            Cancel order
          </button>
        )}
        {cancelling && (
          <form
            className="flex flex-col gap-2 text-xs"
            onSubmit={async (event) => {
              event.preventDefault();
              if (await run("admin-cancel", { reason })) setCancelling(false);
            }}
          >
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason, shown to the customer" required maxLength={300} className="border border-gray-300 px-2 py-1.5" />
            <div className="flex gap-2">
              <button disabled={busy} className="bg-red-700 text-white px-3 py-1.5 cursor-pointer disabled:opacity-50">
                {order.payment && order.paymentMethod !== "COD" ? "Cancel and refund" : "Cancel order"}
              </button>
              <button type="button" onClick={() => setCancelling(false)} className="border border-gray-400 px-3 py-1.5 cursor-pointer">Keep</button>
            </div>
          </form>
        )}

        {order.statusHistory?.length > 0 && (
          <details className="text-xs text-gray-500">
            <summary className="cursor-pointer">History</summary>
            <ul className="mt-1 flex flex-col gap-0.5">
              {order.statusHistory.map((entry, index) => (
                <li key={index}>{when(entry.at)} · {entry.status}{entry.note ? ` (${entry.note})` : ""}</li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </div>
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
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h1 className="text-lg">
          Orders <span className="text-sm text-gray-500">{loading ? "" : `(${orders.length})`}</span>
        </h1>
        <div className="flex flex-wrap gap-2 text-sm" role="group" aria-label="Show orders">
          {Object.entries(FILTERS).map(([key, { label }]) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 border cursor-pointer ${filter === key ? "bg-black text-white border-black" : "bg-white border-gray-300 hover:border-black"}`}
            >
              {label}
              {key === "action" && actionCount > 0 && <span className="ml-1.5 bg-amber-400 text-black text-xs px-1.5 rounded-full">{actionCount}</span>}
            </button>
          ))}
        </div>
      </div>

      {loading && <p className="py-10 text-center text-gray-500">Loading orders…</p>}
      {!loading && shown.length === 0 && (
        <p className="py-10 text-center text-gray-500">{filter === "all" ? "No orders yet." : "No orders here."}</p>
      )}

      <div className="flex flex-col gap-3">
        {shown.map((order) => <OrderRow key={order._id} order={order} call={call} />)}
      </div>
    </div>
  );
};

export default Orders;
