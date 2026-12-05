import React, { useEffect, useId, useRef, useState } from 'react'
import axios from 'axios'
import { toast } from 'react-toastify'
import { currency } from '../App'
import { apiUrl } from '../utils/backendUrl'
import { apiError } from '../utils/apiError'
import PageHeader from '../components/PageHeader'
import { CloseIcon, PencilIcon, PlusIcon, TagIcon, TrashIcon } from '../components/Icons'

const EMPTY = {
  code: '', description: '', type: 'percent', value: '', maxDiscount: '', minOrder: '',
  expiresOn: '', usageLimit: '', perUserLimit: '1', public: true,
}

const money = (amount) => `${currency}${Number(amount).toLocaleString('en-IN')}`
const day = (date) => new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

const discountText = (coupon) =>
  coupon.type === 'percent'
    ? `${coupon.value}% off${coupon.maxDiscount ? `, up to ${money(coupon.maxDiscount)}` : ''}`
    : `${money(coupon.value)} off`

// Whether customers can use the code right now, and why not
const state = (coupon) => {
  if (!coupon.active) return ['Off', 'bg-gray-100 text-gray-700']
  if (coupon.expiresAt && new Date(coupon.expiresAt) < new Date()) return ['Expired', 'bg-red-50 text-red-700']
  if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) return ['Used up', 'bg-amber-50 text-amber-800']
  return ['Active', 'bg-green-50 text-green-800']
}

// The form's boxes, filled in from a saved code
const toForm = (coupon) => ({
  code: coupon.code,
  description: coupon.description || '',
  type: coupon.type,
  value: String(coupon.value),
  maxDiscount: coupon.maxDiscount ? String(coupon.maxDiscount) : '',
  minOrder: coupon.minOrder ? String(coupon.minOrder) : '',
  expiresOn: coupon.expiresAt ? new Date(coupon.expiresAt).toLocaleDateString('en-CA') : '',
  usageLimit: coupon.usageLimit ? String(coupon.usageLimit) : '',
  perUserLimit: String(coupon.perUserLimit ?? 1),
  public: Boolean(coupon.public),
})

// Numbers are sent as numbers. Empty boxes are left out of a new code; on an edit they
// are sent as null, which clears the limit.
const toPayload = (form, editing) => {
  const empty = editing ? null : undefined
  const number = (value) => (value === '' ? empty : Number(value))
  return {
    ...(editing ? {} : { code: form.code }),
    description: form.description || (editing ? '' : undefined),
    type: form.type,
    value: number(form.value),
    maxDiscount: form.type === 'percent' ? number(form.maxDiscount) : empty,
    minOrder: form.minOrder === '' ? (editing ? 0 : undefined) : Number(form.minOrder),
    // The code works until the end of the chosen day
    expiresAt: form.expiresOn ? new Date(`${form.expiresOn}T23:59:59`).toISOString() : empty,
    usageLimit: number(form.usageLimit),
    perUserLimit: form.perUserLimit === '' ? 1 : Number(form.perUserLimit),
    public: form.public,
  }
}

// A labelled box. The hint is linked as its description, so the label stays short.
function Field({ label, hint, children }) {
  const id = useId()
  return (
    <div className='flex flex-col gap-1.5'>
      <label htmlFor={id} className='label'>{label}</label>
      {React.cloneElement(children, { id, 'aria-describedby': hint ? `${id}-hint` : undefined })}
      {hint && <span id={`${id}-hint`} className='text-xs text-muted'>{hint}</span>}
    </div>
  )
}

// A new code, or changes to one (existing)
function CouponForm({ token, existing, onSaved, onClose }) {
  const [form, setForm] = useState(() => (existing ? toForm(existing) : EMPTY))
  const titleId = useId()
  // Brought into view when it opens, e.g. after Edit on a code far down the list
  const formRef = useRef(null)
  useEffect(() => {
    formRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [])
  const [saving, setSaving] = useState(false)
  const set = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.type === 'checkbox' ? event.target.checked : event.target.value }))

  const submit = async (event) => {
    event.preventDefault()
    setSaving(true)
    try {
      const path = existing ? '/api/coupon/edit' : '/api/coupon/add'
      const body = existing ? { id: existing._id, ...toPayload(form, true) } : toPayload(form, false)
      const { data } = await axios.post(apiUrl(path), body, { headers: { token } })
      if (data.success) {
        toast.success(data.message)
        onSaved(data.coupon)
      } else {
        toast.error(data.message)
      }
    } catch (error) {
      toast.error(apiError(error))
    } finally {
      setSaving(false)
    }
  }

  const percent = form.type === 'percent'
  const today = new Date().toLocaleDateString('en-CA')

  return (
    <form onSubmit={submit} className='card p-5 sm:p-7 mb-6 scroll-mt-24' aria-labelledby={titleId} ref={formRef}>
      <div className='flex items-start justify-between gap-4 mb-5'>
        <div>
          <h2 id={titleId} className='font-display text-xl'>{existing ? `Edit ${existing.code}` : 'New code'}</h2>
          <p className='text-sm text-muted mt-0.5'>
            {existing ? "Orders that already used it keep their discount." : 'Customers enter it in the cart or at checkout.'}
          </p>
        </div>
        <button type='button' onClick={onClose} className='w-9 h-9 -mr-2 rounded-full flex items-center justify-center hover:bg-sand cursor-pointer' aria-label='Close'>
          <CloseIcon className='w-5 h-5' />
        </button>
      </div>

      <div className='grid gap-4 sm:grid-cols-2'>
        <Field label='Code' hint={existing ? "Codes can't be renamed, as orders refer to them" : '3 to 20 letters or numbers'}>
          <input value={form.code} onChange={(e) => setForm((c) => ({ ...c, code: e.target.value.toUpperCase().replace(/\s/g, '') }))} className='field uppercase' placeholder='WELCOME10' required maxLength={20} readOnly={Boolean(existing)} />
        </Field>
        <Field label='Description' hint='Shown to customers'>
          <input value={form.description} onChange={set('description')} className='field' placeholder='10% off your first order' maxLength={200} />
        </Field>

        <fieldset className='sm:col-span-2'>
          <legend className='label mb-1.5'>Discount</legend>
          <div className='flex flex-wrap gap-2'>
            {[['percent', 'Percentage'], ['flat', 'Flat amount']].map(([value, label]) => (
              <button
                key={value}
                type='button'
                aria-pressed={form.type === value}
                onClick={() => setForm((c) => ({ ...c, type: value }))}
                className={`rounded-full border px-4 py-2 text-sm font-medium cursor-pointer ${form.type === value ? 'bg-ink border-ink text-paper' : 'bg-white border-gray-300 hover:border-ink'}`}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>

        <Field label={percent ? 'Percent off' : `Amount off (${currency})`}>
          <input type='number' min='1' max={percent ? 100 : undefined} step='any' value={form.value} onChange={set('value')} className='field' required />
        </Field>
        {percent ? (
          <Field label={`Largest discount (${currency})`} hint='Optional cap'>
            <input type='number' min='1' step='any' value={form.maxDiscount} onChange={set('maxDiscount')} className='field' placeholder='No cap' />
          </Field>
        ) : <div className='hidden sm:block' />}

        <Field label={`Minimum order (${currency})`} hint='Items only, before delivery'>
          <input type='number' min='0' step='any' value={form.minOrder} onChange={set('minOrder')} className='field' placeholder='None' />
        </Field>
        <Field label='Expires on' hint='Works until the end of this day'>
          <input type='date' min={existing ? undefined : today} value={form.expiresOn} onChange={set('expiresOn')} className='field' />
        </Field>
        <Field label='Total uses' hint={existing?.usedCount ? `Across all customers. Used ${existing.usedCount} times so far.` : 'Across all customers'}>
          <input type='number' min={Math.max(1, existing?.usedCount || 0)} step='1' value={form.usageLimit} onChange={set('usageLimit')} className='field' placeholder='No limit' />
        </Field>
        <Field label='Uses per customer' hint='0 means no limit'>
          <input type='number' min='0' step='1' value={form.perUserLimit} onChange={set('perUserLimit')} className='field' />
        </Field>
      </div>

      <label className='flex items-start gap-3 mt-5 text-sm cursor-pointer'>
        <input type='checkbox' checked={form.public} onChange={set('public')} className='mt-0.5 w-4 h-4 accent-ink' />
        <span>
          <span className='font-medium'>Show as an offer in the cart</span>
          <span className='block text-muted'>If this is off, only shoppers who know the code can use it.</span>
        </span>
      </label>

      <div className='flex gap-2 mt-6'>
        <button type='submit' disabled={saving} className='btn btn-primary'>
          {existing ? (saving ? 'Saving…' : 'Save changes') : saving ? 'Creating…' : 'Create code'}
        </button>
        <button type='button' onClick={onClose} className='btn btn-outline'>Cancel</button>
      </div>
    </form>
  )
}

const Coupons = ({ token }) => {
  const [coupons, setCoupons] = useState([])
  const [loading, setLoading] = useState(true)
  const [adding, setAdding] = useState(false)
  // The code being edited
  const [editing, setEditing] = useState(null)
  const [busyId, setBusyId] = useState(null)

  useEffect(() => {
    let current = true
    axios.post(apiUrl('/api/coupon/list'), {}, { headers: { token } })
      .then(({ data }) => {
        if (!current) return
        if (data.success) setCoupons(data.coupons)
        else toast.error(data.message)
      })
      .catch((error) => current && toast.error(apiError(error)))
      .finally(() => current && setLoading(false))
    return () => { current = false }
  }, [token])

  const call = async (coupon, path, body) => {
    setBusyId(coupon._id)
    try {
      const { data } = await axios.post(apiUrl(`/api/coupon/${path}`), { id: coupon._id, ...body }, { headers: { token } })
      if (!data.success) {
        toast.error(data.message)
        return null
      }
      toast.success(data.message)
      return data
    } catch (error) {
      toast.error(apiError(error))
      return null
    } finally {
      setBusyId(null)
    }
  }

  const toggle = async (coupon) => {
    const data = await call(coupon, 'update', { active: !coupon.active })
    if (data) replace(data.coupon)
  }

  // Puts a saved code back in the list, keeping its results
  const replace = (saved) => setCoupons((list) => list.map((item) => (item._id === saved._id ? { ...saved, stats: item.stats } : item)))

  const remove = async (coupon) => {
    if (!window.confirm(`Delete code ${coupon.code}? Orders that used it keep their discount.`)) return
    if (await call(coupon, 'remove')) setCoupons((list) => list.filter((item) => item._id !== coupon._id))
  }

  const active = coupons.filter((coupon) => state(coupon)[0] === 'Active').length
  const note = loading ? 'Loading…' : `${coupons.length} code${coupons.length === 1 ? '' : 's'} · ${active} active`

  return (
    <>
      <PageHeader title='Coupons' note={note}>
        {!adding && !editing && (
          <button type='button' onClick={() => setAdding(true)} className='btn btn-primary btn-sm'>
            <PlusIcon className='w-4 h-4' /> New code
          </button>
        )}
      </PageHeader>

      {adding && (
        <CouponForm
          token={token}
          onClose={() => setAdding(false)}
          onSaved={(coupon) => { setCoupons((list) => [{ ...coupon, stats: { orders: 0, discount: 0, sales: 0 } }, ...list]); setAdding(false) }}
        />
      )}
      {editing && (
        <CouponForm
          key={editing._id}
          token={token}
          existing={editing}
          onClose={() => setEditing(null)}
          onSaved={(coupon) => { replace(coupon); setEditing(null) }}
        />
      )}

      <div className={`card overflow-hidden ${loading ? 'opacity-60' : ''}`}>
        <div className='hidden md:grid grid-cols-[1.8fr_1.4fr_0.9fr_1.3fr_1fr_15rem] items-center gap-4 px-5 py-3 bg-gray-50 border-b border-line text-xs font-semibold uppercase tracking-wider text-muted'>
          <span>Code</span>
          <span>Discount</span>
          <span>Min. order</span>
          <span>Used · results</span>
          <span>Expires</span>
          <span className='text-right'>Status</span>
        </div>

        <ul className='divide-y divide-line'>
          {coupons.map((coupon) => {
            const [label, tone] = state(coupon)
            return (
              <li key={coupon._id} className='grid grid-cols-[1fr_auto] md:grid-cols-[1.8fr_1.4fr_0.9fr_1.3fr_1fr_15rem] items-center gap-x-4 gap-y-2 px-4 md:px-5 py-4 text-sm'>
                <div className='min-w-0'>
                  <p className='flex items-center gap-2 font-semibold tracking-wide'>
                    <TagIcon className='w-4 h-4 text-accent shrink-0' /> {coupon.code}
                  </p>
                  {coupon.description && <p className='text-xs text-muted mt-0.5'>{coupon.description}</p>}
                  {coupon.public && <p className='text-xs text-accent mt-0.5'>Shown in the cart</p>}
                  {/* Details fold under the code on small screens */}
                  <p className='md:hidden text-xs text-gray-600 mt-2'>
                    {discountText(coupon)}
                    {coupon.minOrder > 0 && ` · min. ${money(coupon.minOrder)}`}
                    {` · used ${coupon.usedCount}${coupon.usageLimit ? ` of ${coupon.usageLimit}` : ''}`}
                    {coupon.expiresAt && ` · until ${day(coupon.expiresAt)}`}
                  </p>
                  {coupon.stats?.orders > 0 && (
                    <p className='md:hidden text-xs text-muted mt-1'>{money(coupon.stats.discount)} off across {coupon.stats.orders} order{coupon.stats.orders === 1 ? '' : 's'} · {money(coupon.stats.sales)} sales</p>
                  )}
                </div>
                <p className='hidden md:block'>{discountText(coupon)}</p>
                <p className='hidden md:block text-gray-700'>{coupon.minOrder > 0 ? money(coupon.minOrder) : '—'}</p>
                <div className='hidden md:block text-gray-700'>
                  <p className='tabular-nums'>{coupon.usedCount}{coupon.usageLimit ? ` / ${coupon.usageLimit}` : ''}</p>
                  {coupon.stats?.orders > 0 && (
                    <p className='text-xs text-muted mt-0.5' title={`${coupon.stats.orders} order${coupon.stats.orders === 1 ? '' : 's'} that went ahead, worth ${money(coupon.stats.sales)}`}>
                      {money(coupon.stats.discount)} off · {money(coupon.stats.sales)} sales
                    </p>
                  )}
                </div>
                <p className='hidden md:block text-gray-700'>{coupon.expiresAt ? day(coupon.expiresAt) : 'Never'}</p>
                <div className='flex flex-col md:flex-row items-end md:items-center justify-end gap-2'>
                  <span className={`pill ${tone}`}>{label}</span>
                  <div className='flex items-center gap-1'>
                    <button type='button' onClick={() => toggle(coupon)} disabled={busyId === coupon._id} className='btn btn-ghost btn-sm whitespace-nowrap' aria-label={`${coupon.active ? 'Turn off' : 'Turn on'} ${coupon.code}`}>
                      {coupon.active ? 'Turn off' : 'Turn on'}
                    </button>
                    <button
                      type='button'
                      onClick={() => { setAdding(false); setEditing(coupon) }}
                      className='w-9 h-9 flex items-center justify-center rounded-full text-muted hover:bg-sand hover:text-ink cursor-pointer'
                      title='Edit'
                      aria-label={`Edit ${coupon.code}`}
                    >
                      <PencilIcon className='w-4 h-4' />
                    </button>
                    <button
                      type='button'
                      onClick={() => remove(coupon)}
                      disabled={busyId === coupon._id}
                      className='w-9 h-9 flex items-center justify-center rounded-full text-muted hover:bg-red-50 hover:text-red-700 cursor-pointer'
                      title='Delete'
                      aria-label={`Delete ${coupon.code}`}
                    >
                      <TrashIcon className='w-4 h-4' />
                    </button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>

        {!loading && coupons.length === 0 && (
          <div className='py-16 px-6 text-center'>
            <p className='font-display text-2xl mb-2'>No codes yet</p>
            <p className='text-sm text-muted mb-6'>Create a discount code to run a sale or welcome new customers.</p>
            {!adding && (
              <button type='button' onClick={() => setAdding(true)} className='btn btn-primary btn-sm'>
                <PlusIcon className='w-4 h-4' /> New code
              </button>
            )}
          </div>
        )}
      </div>
    </>
  )
}

export default Coupons
