import { money } from '../utils/format'
import { awaitingPayment } from '../utils/orders'

// Pieces of an order shared by the orders page and the returns queue

const STATUS_TONES = {
  Cancelled: 'bg-red-50 text-red-700',
  'Return requested': 'bg-amber-50 text-amber-800',
  'Awaiting payment': 'bg-amber-50 text-amber-800',
  Returned: 'bg-gray-100 text-gray-700',
  Delivered: 'bg-green-50 text-green-800',
}

export function StatusBadge({ status, className = '' }) {
  return <span className={`pill ${STATUS_TONES[status] || 'bg-sand text-ink'} ${className}`}>{status}</span>
}

export function PaymentPill({ order }) {
  if (order.payment) return <span className='pill bg-green-50 text-green-800'>Paid</span>
  if (awaitingPayment(order)) return <span className='pill bg-amber-50 text-amber-800'>Awaiting payment</span>
  return <span className='pill bg-gray-100 text-gray-700'>Pay on delivery</span>
}

export function RefundInfo({ refund, onAction, busy }) {
  if (!refund) return null
  const how = refund.method === 'manual' ? 'cash refund (pay the customer yourself)' : `${refund.method} refund`
  const tone = refund.status === 'failed' ? 'bg-red-50 text-red-700' : refund.status === 'processed' ? 'bg-green-50 text-green-800' : 'bg-amber-50 text-amber-800'
  return (
    <div className='rounded-xl bg-gray-50 p-3 text-xs flex flex-col gap-2'>
      <p className='flex flex-wrap items-center gap-x-2 gap-y-1'>
        <span className='font-semibold text-ink'>Refund {money(refund.amount)}</span>
        <span className='text-muted'>{how}</span>
        <span className={`pill ${tone}`}>{refund.status}</span>
      </p>
      {refund.error && <p className='text-red-700'>{refund.error}</p>}
      {refund.status === 'failed' && (
        <button type='button' disabled={busy} onClick={onAction} className='btn btn-outline btn-sm self-start'>
          Retry refund
        </button>
      )}
      {refund.method === 'manual' && refund.status === 'pending' && (
        <button type='button' disabled={busy} onClick={onAction} className='btn btn-outline btn-sm self-start'>
          Mark as paid back
        </button>
      )}
    </div>
  )
}

export function OrderItems({ items }) {
  return (
    <ul className='flex flex-col gap-3'>
      {items.map((item, index) => (
        <li className='flex items-center gap-3' key={index}>
          {item.image?.[0] ? (
            <img className='w-12 aspect-4/5 object-cover rounded-lg bg-gray-100 shrink-0' src={item.image[0]} alt='' />
          ) : (
            <span className='w-12 aspect-4/5 rounded-lg bg-gray-100 shrink-0' />
          )}
          <div className='min-w-0'>
            <p className='font-medium leading-snug'>{item.name}</p>
            <p className='text-xs text-muted mt-0.5'>
              Size {item.size} × {item.quantity}
              {item.price ? ` · ${money(item.price)} each` : ''}
            </p>
          </div>
        </li>
      ))}
    </ul>
  )
}
