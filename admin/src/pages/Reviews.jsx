import React, { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'react-toastify'
import PageHeader from '../components/PageHeader'
import Pager from '../components/Pager'
import { ReplyIcon, SearchIcon, StarIcon, TrashIcon } from '../components/Icons'
import { apiError } from '../utils/apiError'
import { adminPost } from '../utils/api'
import { day, plural } from '../utils/format'

const SHOWS = [
  ['all', 'All'],
  ['low', '1 and 2 stars'],
  ['unanswered', 'No reply yet'],
  ['hidden', 'Hidden'],
]

const FIT_LABELS = { small: 'Runs small', true: 'True to size', large: 'Runs large' }

function Stars({ rating }) {
  return (
    <span className='inline-flex items-center gap-0.5' role='img' aria-label={`Rated ${rating} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <StarIcon key={n} className={`w-4 h-4 ${n <= rating ? 'text-accent fill-current' : 'text-gray-300'}`} />
      ))}
    </span>
  )
}

function ReplyForm({ review, onSave, onCancel, busy }) {
  const [text, setText] = useState(review.reply?.text || '')
  return (
    <form
      className='flex flex-col gap-2'
      onSubmit={(event) => {
        event.preventDefault()
        onSave(text)
      }}
    >
      <label className='label' htmlFor={`reply-${review._id}`}>Reply from the store (shown to shoppers under the review)</label>
      <textarea id={`reply-${review._id}`} value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={1000} required className='field resize-y' />
      <div className='flex flex-wrap gap-2'>
        <button disabled={busy || !text.trim()} className='btn btn-primary btn-sm'>{review.reply ? 'Save reply' : 'Post reply'}</button>
        <button type='button' onClick={onCancel} className='btn btn-ghost btn-sm'>Cancel</button>
      </div>
    </form>
  )
}

function ReviewCard({ review, act }) {
  const [replying, setReplying] = useState(false)
  const [busy, setBusy] = useState(false)

  const run = async (path, body) => {
    setBusy(true)
    const ok = await act(path, { id: review._id, ...body })
    setBusy(false)
    return ok
  }

  return (
    <li className={`grid gap-4 p-4 sm:p-5 sm:grid-cols-[3.5rem_1fr] ${review.hidden ? 'bg-gray-50' : ''}`}>
      {review.product.image ? (
        <img src={review.product.image} alt='' className='hidden sm:block w-14 aspect-4/5 object-cover rounded-lg bg-gray-100' />
      ) : (
        <span className='hidden sm:block w-14 aspect-4/5 rounded-lg bg-gray-100' />
      )}
      <div className='min-w-0'>
        <p className='text-xs text-muted mb-2'>{review.product.name}</p>
        <div className='flex flex-wrap items-center gap-x-3 gap-y-1'>
          <Stars rating={review.rating} />
          {review.title && <h2 className='font-semibold'>{review.title}</h2>}
          {review.hidden && <span className='pill bg-gray-200 text-gray-700'>Hidden from shoppers</span>}
        </div>
        <p className='mt-2 text-sm text-gray-700 leading-relaxed whitespace-pre-line'>{review.comment}</p>
        <p className='mt-2 text-xs text-muted'>
          {review.name}
          {review.size && ` · size ${review.size}`}
          {review.fit && ` · ${FIT_LABELS[review.fit]}`}
          {` · ${day(review.createdAt)}`}
        </p>

        {review.reply && !replying && (
          <div className='mt-3 border-l-2 border-accent/40 pl-3 text-sm'>
            <p className='text-xs font-semibold'>Your reply · {day(review.reply.at)}</p>
            <p className='mt-1 text-gray-700 whitespace-pre-line'>{review.reply.text}</p>
          </div>
        )}
        {replying && (
          <div className='mt-4'>
            <ReplyForm review={review} busy={busy} onCancel={() => setReplying(false)} onSave={async (text) => { if (await run('reply', { text })) setReplying(false) }} />
          </div>
        )}

        {!replying && (
          <div className='mt-3 flex flex-wrap items-center gap-1 -ml-3'>
            <button type='button' onClick={() => setReplying(true)} className='btn btn-ghost btn-sm'>
              <ReplyIcon className='w-4 h-4' /> {review.reply ? 'Edit reply' : 'Reply'}
            </button>
            {review.reply && (
              <button type='button' disabled={busy} onClick={() => run('reply', { text: '' })} className='btn btn-ghost btn-sm'>Remove reply</button>
            )}
            <button type='button' disabled={busy} onClick={() => run('hide', { hidden: !review.hidden })} className='btn btn-ghost btn-sm'>
              {review.hidden ? 'Show to shoppers' : 'Hide'}
            </button>
            <button
              type='button'
              disabled={busy}
              onClick={() => window.confirm(`Delete ${review.name}'s review of ${review.product.name}? This can't be undone.`) && run('remove')}
              className='btn btn-ghost btn-sm text-red-700 hover:bg-red-50'
            >
              <TrashIcon className='w-4 h-4' /> Delete
            </button>
          </div>
        )}
      </div>
    </li>
  )
}

const Reviews = ({ token }) => {
  // The dashboard links here with ?show=low
  const [params] = useSearchParams()
  const [show, setShow] = useState(() => (SHOWS.some(([key]) => key === params.get('show')) ? params.get('show') : 'all'))
  const [rating, setRating] = useState('')
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(true)

  // Search once typing pauses
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [search])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const body = { page, show }
      if (rating) body.rating = Number(rating)
      if (query) body.q = query
      const data = await adminPost('/api/review/admin/list', body, token)
      // A page left empty (its last review hidden or deleted) steps back one
      if (data.success && data.reviews.length === 0 && page > 1) setPage(page - 1)
      else if (data.success) setResult(data)
      else toast.error(data.message)
    } catch (error) {
      toast.error(apiError(error))
    } finally {
      setLoading(false)
    }
  }, [token, page, show, rating, query])

  useEffect(() => {
    load()
  }, [load])

  const act = async (path, body) => {
    try {
      const data = await adminPost(`/api/review/admin/${path}`, body, token)
      if (data.success) toast.success(data.message)
      else toast.error(data.message)
      // Load again: the review may have left this list, and the counts change
      await load()
      return data.success
    } catch (error) {
      toast.error(apiError(error))
      return false
    }
  }

  const counts = result?.counts
  const filtered = Boolean(rating || query)
  const note = !result ? 'Loading…' : `${plural(counts.all, 'review')}${filtered ? ' match' : ''} · ${counts.hidden} hidden`

  return (
    <>
      <PageHeader title='Reviews' note={note} />

      <div className='flex flex-wrap gap-2 mb-4' role='group' aria-label='Show reviews'>
        {SHOWS.map(([key, label]) => (
          <button
            key={key}
            type='button'
            aria-pressed={show === key}
            onClick={() => { setShow(key); setPage(1) }}
            className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium cursor-pointer transition-colors ${show === key ? 'bg-ink text-paper border-ink' : 'bg-white border-gray-300 hover:border-ink'}`}
          >
            {label}
            {key !== 'all' && counts?.[key] > 0 && (
              <span className={`min-w-5 h-5 px-1.5 rounded-full text-[11px] leading-5 font-semibold ${show === key ? 'bg-paper text-ink' : key === 'low' ? 'bg-accent text-white' : 'bg-gray-100 text-gray-700'}`}>{counts[key]}</span>
            )}
          </button>
        ))}
      </div>

      <div className='flex flex-col sm:flex-row gap-2 mb-6'>
        <label className='relative flex-1 sm:max-w-sm'>
          <SearchIcon className='w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-muted pointer-events-none' />
          <input type='search' value={search} onChange={(e) => setSearch(e.target.value)} placeholder='Search reviews, names or products' className='field pl-10' aria-label='Search reviews' />
        </label>
        <select value={rating} onChange={(e) => { setRating(e.target.value); setPage(1) }} className='field sm:w-44 cursor-pointer' aria-label='Rating'>
          <option value=''>Any rating</option>
          {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{plural(n, 'star')}</option>)}
        </select>
      </div>

      <div className={`card overflow-hidden transition-opacity ${loading && result ? 'opacity-60' : ''}`} aria-busy={loading}>
        {!result && <p className='py-16 text-center text-muted'>Loading reviews…</p>}
        {result && result.reviews.length === 0 && (
          <div className='py-16 px-6 text-center'>
            <p className='font-display text-2xl mb-2'>{filtered ? 'No reviews match' : show === 'all' ? 'No reviews yet' : 'Nothing here'}</p>
            <p className='text-sm text-muted'>
              {filtered ? 'Try another search or rating.' : show === 'all' ? 'Customers can review products once their order is delivered.' : 'No reviews are in this list right now.'}
            </p>
          </div>
        )}
        <ul className='divide-y divide-line'>
          {result?.reviews.map((review) => <ReviewCard key={review._id} review={review} act={act} />)}
        </ul>
      </div>

      {result && <Pager page={result.page} pages={result.pages} onChange={(next) => { setPage(next); window.scrollTo({ top: 0 }) }} />}
    </>
  )
}

export default Reviews
