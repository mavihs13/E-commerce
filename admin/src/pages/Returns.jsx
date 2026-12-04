import React, { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'react-toastify'
import PageHeader from '../components/PageHeader'
import { OrderItems, RefundInfo } from '../components/OrderParts'
import { METHODS } from '../utils/orders'
import { apiError } from '../utils/apiError'
import { adminPost, countsChanged } from '../utils/api'
import { money, when, day, orderNumber, plural, daysSince } from '../utils/format'
import { useOnOrderChange } from '../utils/live'

// Returns waiting this many days or more are flagged
const SLOW = 3

const customerName = (order) => `${order.address.firstName} ${order.address.lastName}`

const deliveredAt = (order) => [...(order.statusHistory || [])].reverse().find((entry) => entry.status === 'Delivered')?.at

// Where the money goes back if the return is approved
const refundNote = (order) => {
  if (!order.payment) return 'Nothing was paid, so there is nothing to refund.'
  if (order.paymentMethod === 'COD') return `Paid in cash: you pay back ${money(order.amount)} yourself, then mark it as paid back.`
  return `${money(order.amount)} goes back automatically through ${METHODS[order.paymentMethod] || order.paymentMethod}.`
}

function ReturnRequest({ order, call }) {
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const waited = daysSince(order.returnRequest.requestedAt)
  const delivered = deliveredAt(order)

  const decide = async (approve) => {
    if (approve && !window.confirm(`Approve the return of order #${orderNumber(order)}? The items go back into stock${order.payment ? ` and ${money(order.amount)} is refunded` : ''}.`)) return
    setBusy(true)
    await call('return/decide', { orderId: order._id, approve, note })
    setBusy(false)
  }

  return (
    <article className='card overflow-hidden' aria-label={`Return for order ${orderNumber(order)}`}>
      <header className='flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-4 bg-gray-50 border-b border-line text-sm'>
        <div className='flex flex-wrap items-center gap-x-4 gap-y-1'>
          <p className='font-semibold'>#{orderNumber(order)}</p>
          <p>{customerName(order)}</p>
          <span className={`pill ${waited >= SLOW ? 'bg-amber-50 text-amber-800' : 'bg-gray-100 text-gray-700'}`}>
            {waited === 0 ? 'Asked today' : `Waiting ${plural(waited, 'day')}`}
          </span>
        </div>
        <p className='text-muted'>
          {METHODS[order.paymentMethod] || order.paymentMethod} · <span className='font-semibold text-ink text-base'>{money(order.amount)}</span>
        </p>
      </header>

      <div className='grid gap-6 p-5 md:grid-cols-[1.2fr_1fr] text-sm'>
        <div className='flex flex-col gap-4'>
          <OrderItems items={order.items} />
          <p className='text-xs text-muted'>
            {delivered ? `Delivered ${day(delivered)}` : 'Delivered'} · return asked {when(order.returnRequest.requestedAt)}
          </p>
        </div>

        <div className='flex flex-col gap-3'>
          <div className='rounded-xl bg-amber-50 p-3 text-amber-900'>
            <p className='label text-amber-900 mb-1'>Customer's reason</p>
            <p className='whitespace-pre-line'>{order.returnRequest.reason}</p>
          </div>
          <p className='text-xs text-muted'>{refundNote(order)}</p>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder='Note to the customer (optional)' aria-label={`Note to the customer about order ${orderNumber(order)} (optional)`} maxLength={300} className='field' />
          <div className='flex flex-wrap gap-2'>
            <button type='button' disabled={busy} onClick={() => decide(true)} className='btn btn-primary btn-sm'>Approve return</button>
            <button type='button' disabled={busy} onClick={() => decide(false)} className='btn btn-outline btn-sm'>Reject</button>
          </div>
        </div>
      </div>
    </article>
  )
}

function RefundToSort({ order, call }) {
  const [busy, setBusy] = useState(false)
  const why = order.status === 'Cancelled' ? `Cancelled by ${order.cancelledBy === 'store' ? 'the store' : 'the customer'}` : 'Return approved'
  return (
    <li className='grid gap-3 px-5 py-4 sm:grid-cols-[1fr_1.4fr] sm:items-start text-sm'>
      <div>
        <p className='font-semibold'>#{orderNumber(order)} · {customerName(order)}</p>
        <p className='text-xs text-muted mt-0.5'>{why} · {METHODS[order.paymentMethod] || order.paymentMethod}</p>
      </div>
      <RefundInfo
        refund={order.refund}
        busy={busy}
        onAction={async () => {
          setBusy(true)
          await call('refund', { orderId: order._id })
          setBusy(false)
        }}
      />
    </li>
  )
}

const Returns = ({ token }) => {
  const [lists, setLists] = useState(null)

  const load = useCallback(async () => {
    try {
      const [returns, refunds, decided] = await Promise.all([
        adminPost('/api/order/list', { view: 'returns', limit: 50, counts: false }, token),
        adminPost('/api/order/list', { view: 'refunds', limit: 50, counts: false }, token),
        adminPost('/api/order/list', { view: 'decided', limit: 8, counts: false }, token),
      ])
      const failed = [returns, refunds, decided].find((data) => !data.success)
      if (failed) return toast.error(failed.message)
      setLists({ returns, refunds, decided })
    } catch (error) {
      toast.error(apiError(error))
    }
  }, [token])

  useEffect(() => {
    load()
  }, [load])

  // New return requests and refund updates show up as they happen
  useOnOrderChange(load)

  const call = async (path, body) => {
    try {
      const data = await adminPost(`/api/order/${path}`, body, token)
      if (data.success) toast.success(data.message)
      else toast.error(data.message)
      await load()
      countsChanged()
      return data.success
    } catch (error) {
      toast.error(apiError(error))
      return false
    }
  }

  const waiting = lists?.returns.total ?? 0
  const refunds = lists?.refunds.total ?? 0
  const note = !lists ? 'Loading…' : `${plural(waiting, 'return')} to decide · ${plural(refunds, 'refund')} to sort out`

  return (
    <>
      <PageHeader title='Returns' note={note} />

      <section aria-labelledby='waiting-title' className='mb-12'>
        <div className='flex items-baseline justify-between gap-4 mb-4'>
          <h2 id='waiting-title' className='font-display text-2xl'>Waiting for you</h2>
          {waiting > 0 && <p className='text-sm text-muted'>Oldest first</p>}
        </div>
        {lists && waiting === 0 && (
          <div className='card py-12 px-6 text-center'>
            <p className='font-display text-xl mb-1'>No returns to decide</p>
            <p className='text-sm text-muted'>Customers can ask for a return up to 7 days after delivery.</p>
          </div>
        )}
        <div className='flex flex-col gap-4'>
          {lists?.returns.orders.map((order) => <ReturnRequest key={order._id} order={order} call={call} />)}
        </div>
      </section>

      <section aria-labelledby='refunds-title' className='mb-12'>
        <h2 id='refunds-title' className='font-display text-2xl mb-1'>Refunds to sort out</h2>
        <p className='text-sm text-muted mb-4'>Refunds the payment service refused, and cash refunds you still need to pay back.</p>
        {lists && refunds === 0 ? (
          <p className='card px-5 py-6 text-sm text-muted'>None right now. Every refund has gone through or is on its way.</p>
        ) : (
          <ul className='card divide-y divide-line'>
            {lists?.refunds.orders.map((order) => <RefundToSort key={order._id} order={order} call={call} />)}
          </ul>
        )}
      </section>

      {lists?.decided.orders.length > 0 && (
        <section aria-labelledby='decided-title'>
          <div className='flex items-baseline justify-between gap-4 mb-4'>
            <h2 id='decided-title' className='font-display text-2xl'>Recently decided</h2>
            <Link to='/orders?view=closed' className='link text-sm'>All cancelled and returned orders</Link>
          </div>
          <ul className='card divide-y divide-line text-sm'>
            {lists.decided.orders.map((order) => {
              const approved = order.returnRequest.status === 'approved'
              return (
                <li key={order._id} className='flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-5 py-3'>
                  <p>
                    <span className='font-semibold'>#{orderNumber(order)}</span> · {customerName(order)}
                    <span className='block text-xs text-muted'>{order.returnRequest.reason}</span>
                  </p>
                  <p className='flex items-center gap-3 text-xs text-muted'>
                    {order.returnRequest.decidedAt && day(order.returnRequest.decidedAt)}
                    <span className={`pill ${approved ? 'bg-green-50 text-green-800' : 'bg-gray-100 text-gray-700'}`}>{approved ? 'Approved' : 'Rejected'}</span>
                  </p>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </>
  )
}

export default Returns
