import React, { useContext, useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'react-toastify'
import { ShopContext } from '../Context/ShopContext'
import { Stars, StarGlyph } from './Stars'
import { FitMeter } from './SizeGuide'

const RATING_WORDS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent']
const FITS = [['small', 'Runs small'], ['true', 'True to size'], ['large', 'Runs large']]
const FIT_LABELS = Object.fromEntries(FITS)
const SORTS = [['newest', 'Newest'], ['highest', 'Highest rated'], ['lowest', 'Lowest rated']]

const formatDate = (date) => new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

function ReviewForm({ productId, existing, onSaved, onCancel }) {
  const { backendUrl, token } = useContext(ShopContext)
  const [rating, setRating] = useState(existing?.rating ?? 0)
  const [hover, setHover] = useState(0)
  const [title, setTitle] = useState(existing?.title ?? '')
  const [comment, setComment] = useState(existing?.comment ?? '')
  const [fit, setFit] = useState(existing?.fit ?? '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    if (!rating) return setError('Choose a star rating')
    if (comment.trim().length < 10) return setError('Tell other shoppers a little more (at least 10 characters)')
    setSaving(true)
    setError('')
    try {
      const { data } = await axios.post(
        backendUrl + '/api/review/save',
        { productId, rating, title, comment, ...(fit ? { fit } : {}) },
        { headers: { token } },
      )
      if (data.success) {
        toast.success(data.message)
        onSaved(data.review)
      } else if (!data.authFailed) {
        setError(data.message.replace(/^\w+: /, ''))
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const shown = hover || rating

  return (
    <form onSubmit={submit} className='card p-5 sm:p-6 flex flex-col gap-5' aria-label={existing ? 'Edit your review' : 'Write a review'}>
      <fieldset>
        <legend className='label mb-2'>Your rating</legend>
        <div className='flex items-center gap-3'>
          <div className='flex' role='radiogroup' aria-label='Rating' onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type='button'
                role='radio'
                aria-checked={rating === value}
                aria-label={`${value} star${value === 1 ? '' : 's'}, ${RATING_WORDS[value]}`}
                onClick={() => setRating(value)}
                onMouseEnter={() => setHover(value)}
                className='p-1 text-accent cursor-pointer'
              >
                <StarGlyph className='w-7 h-7' filled={value <= shown} />
              </button>
            ))}
          </div>
          <span className='text-sm text-muted min-w-20' aria-hidden='true'>{RATING_WORDS[shown]}</span>
        </div>
      </fieldset>

      <fieldset>
        <legend className='label mb-2'>How did the size feel? <span className='font-normal text-muted'>(optional)</span></legend>
        <div className='flex flex-wrap gap-2'>
          {FITS.map(([value, label]) => (
            <button
              key={value}
              type='button'
              aria-pressed={fit === value}
              onClick={() => setFit(fit === value ? '' : value)}
              className={`rounded-full border px-4 py-2 text-sm font-medium cursor-pointer transition-colors ${fit === value ? 'bg-ink border-ink text-paper' : 'bg-white border-gray-300 hover:border-ink'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </fieldset>

      <label className='flex flex-col gap-1.5'>
        <span className='label'>Title <span className='font-normal text-muted'>(optional)</span></span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} className='field' placeholder='Sum it up in a few words' />
      </label>

      <label className='flex flex-col gap-1.5'>
        <span className='label'>Your review</span>
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          maxLength={2000}
          rows={4}
          className='field resize-y'
          placeholder='What did you like or dislike? How was the fabric and the fit?'
        />
      </label>

      {error && <p className='text-sm text-red-700' role='alert'>{error}</p>}

      <div className='flex flex-wrap gap-2'>
        <button type='submit' disabled={saving} className='btn btn-primary'>
          {saving ? 'Saving…' : existing ? 'Save changes' : 'Post review'}
        </button>
        <button type='button' onClick={onCancel} className='btn btn-outline'>Cancel</button>
      </div>
    </form>
  )
}

function ReviewItem({ review, own = false }) {
  return (
    <article className='py-6 first:pt-0'>
      <div className='flex flex-wrap items-center gap-x-3 gap-y-1'>
        <Stars value={review.rating} className='w-4 h-4' />
        {review.title && <h3 className='font-semibold'>{review.title}</h3>}
      </div>
      <p className='mt-2 text-gray-700 leading-relaxed whitespace-pre-line'>{review.comment}</p>
      <p className='mt-3 text-xs text-muted flex flex-wrap gap-x-2 gap-y-1'>
        <span className='font-medium text-ink'>{own ? 'You' : review.name}</span>
        <span aria-hidden='true'>·</span>
        <span>Verified buyer</span>
        {review.size && <><span aria-hidden='true'>·</span><span>Size {review.size}</span></>}
        {review.fit && <><span aria-hidden='true'>·</span><span>{FIT_LABELS[review.fit]}</span></>}
        <span aria-hidden='true'>·</span>
        <time dateTime={review.createdAt}>{formatDate(review.createdAt)}</time>
      </p>
      {review.reply && (
        <div className='mt-4 ml-3 sm:ml-5 border-l-2 border-accent/40 pl-4 text-sm'>
          <p className='font-semibold'>Reply from the store</p>
          <p className='mt-1 text-gray-700 leading-relaxed whitespace-pre-line'>{review.reply.text}</p>
        </div>
      )}
    </article>
  )
}

// Rating summary, the shopper's own review or a way to write one, and everyone's reviews.
// onSummary gets the totals each time they load, so the page can show the fit and rating.
function Reviews({ productId, onSummary }) {
  const { backendUrl, token } = useContext(ShopContext)
  const location = useLocation()
  const section = useRef(null)

  const [summary, setSummary] = useState(null)
  const [reviews, setReviews] = useState([])
  const [sort, setSort] = useState('newest')
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [loading, setLoading] = useState(true)
  // Bumped after the shopper saves or deletes their review, to load the list again
  const [version, setVersion] = useState(0)

  // { canReview, review } for the logged-in shopper
  const [mine, setMine] = useState(null)
  const [writing, setWriting] = useState(false)

  useEffect(() => {
    let current = true
    axios.get(backendUrl + '/api/review/list', { params: { productId, sort, page } })
      .then(({ data }) => {
        if (!current || !data.success) return
        setReviews((list) => (page === 1 ? data.reviews : [...list, ...data.reviews]))
        setSummary(data.summary)
        setPages(data.pages)
        onSummary?.(data.summary)
      })
      .catch((error) => console.log(error))
      .finally(() => current && setLoading(false))
    return () => { current = false }
    // onSummary is a new function each render of the page; the list only depends on these
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backendUrl, productId, sort, page, version])

  useEffect(() => {
    if (!token) return
    let current = true
    axios.post(backendUrl + '/api/review/mine', { productId }, { headers: { token } })
      .then(({ data }) => {
        if (!current || !data.success) return
        setMine(data)
        // A "Write a review" link from the orders page opens the form
        if (location.hash === '#write-review' && data.canReview && !data.review) setWriting(true)
      })
      .catch((error) => console.log(error))
    return () => { current = false }
  }, [backendUrl, token, productId, location.hash])

  // Links to #reviews or #write-review scroll here
  useEffect(() => {
    if (['#reviews', '#write-review'].includes(location.hash)) {
      section.current?.scrollIntoView({ block: 'start' })
    }
  }, [location.hash])

  const reload = () => {
    setPage(1)
    setVersion((value) => value + 1)
  }

  const saved = (review) => {
    setMine((current) => ({ ...current, review }))
    setWriting(false)
    reload()
  }

  const remove = async () => {
    if (!window.confirm('Delete your review?')) return
    try {
      const { data } = await axios.post(backendUrl + '/api/review/remove', { productId }, { headers: { token } })
      if (data.success) {
        toast.success(data.message)
        setMine((current) => ({ ...current, review: null }))
        reload()
      } else if (!data.authFailed) {
        toast.error(data.message)
      }
    } catch (error) {
      toast.error(error.message)
    }
  }

  const count = summary?.count ?? 0
  const ownReview = token ? mine?.review : null
  // Everyone else's reviews; the shopper's own is shown separately
  const others = ownReview ? reviews.filter((item) => item._id !== ownReview._id) : reviews

  // What the shopper can do: write, edit or delete their review, or why they can't
  let action
  if (writing) {
    action = <ReviewForm productId={productId} existing={ownReview} onSaved={saved} onCancel={() => setWriting(false)} />
  } else if (ownReview) {
    action = (
      <div className='card p-5 sm:p-6'>
        <p className='eyebrow mb-3'>Your review</p>
        {ownReview.hidden && (
          <p className='mb-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900'>
            The store has hidden this review, so other shoppers don't see it. Editing it won't show it again.
          </p>
        )}
        <ReviewItem review={ownReview} own />
        <div className='flex gap-2'>
          <button type='button' onClick={() => setWriting(true)} className='btn btn-outline btn-sm'>Edit</button>
          <button type='button' onClick={remove} className='btn btn-ghost btn-sm text-red-700'>Delete</button>
        </div>
      </div>
    )
  } else if (!token) {
    action = (
      <p className='text-sm text-muted'>
        Bought this? <Link to='/login' state={{ from: `${location.pathname}#write-review` }} className='link'>Log in</Link> to review it.
      </p>
    )
  } else if (mine?.canReview) {
    action = <button type='button' onClick={() => setWriting(true)} className='btn btn-primary'>Write a review</button>
  } else if (mine) {
    action = <p className='text-sm text-muted'>Only customers who received this product can review it.</p>
  }

  return (
    <section id='reviews' ref={section} className='mt-24 scroll-mt-24' aria-labelledby='reviews-title'>
      <h2 id='reviews-title' className='font-display text-2xl sm:text-3xl leading-tight'>Customer reviews</h2>

      <div className='mt-8 grid gap-10 md:grid-cols-[17rem_1fr] lg:gap-16 items-start'>
        {/* Totals */}
        <div className='flex flex-col gap-6'>
          {count > 0 ? (
            <>
              <div>
                <p className='flex items-end gap-3'>
                  <span className='font-display text-5xl leading-none'>{summary.average.toFixed(1)}</span>
                  <span className='pb-1'><Stars value={summary.average} className='w-5 h-5' /></span>
                </p>
                <p className='text-sm text-muted mt-2'>Based on {count} review{count === 1 ? '' : 's'}</p>
              </div>
              <ul className='flex flex-col gap-1.5 text-sm' aria-label='Reviews by rating'>
                {[5, 4, 3, 2, 1].map((stars) => (
                  <li key={stars} className='grid grid-cols-[3.5rem_1fr_2rem] items-center gap-2'>
                    <span className='text-muted'>{stars} star{stars === 1 ? '' : 's'}</span>
                    <span className='h-2 rounded-full bg-gray-200 overflow-hidden' aria-hidden='true'>
                      <span className='block h-full rounded-full bg-accent' style={{ width: `${(summary.stars[stars] / count) * 100}%` }} />
                    </span>
                    <span className='text-right tabular-nums text-muted'>{summary.stars[stars]}</span>
                  </li>
                ))}
              </ul>
              {summary.fit && <FitMeter fit={summary.fit} />}
            </>
          ) : (
            !loading && (
              <div>
                <p className='font-display text-xl'>No reviews yet</p>
                <p className='text-sm text-muted mt-1'>Reviews come from customers who received this product.</p>
              </div>
            )
          )}
          {!writing && action}
        </div>

        {/* The reviews */}
        <div className='min-w-0'>
          {writing && <div className='mb-8'>{action}</div>}

          {count > 1 && (
            <div className='flex items-center justify-between gap-3 mb-4'>
              <p className='text-sm text-muted'>Showing {Math.min(reviews.length, count)} of {count}</p>
              <select
                value={sort}
                onChange={(e) => { setSort(e.target.value); setPage(1) }}
                className='field w-auto py-2 text-sm cursor-pointer'
                aria-label='Sort reviews'
              >
                {SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
          )}

          {others.length > 0 && (
            <div className='divide-y divide-line border-t border-line pt-6'>
              {others.map((review) => <ReviewItem key={review._id} review={review} />)}
            </div>
          )}

          {page < pages && (
            <button type='button' onClick={() => setPage(page + 1)} className='btn btn-outline mt-4'>
              Show more reviews
            </button>
          )}
        </div>
      </div>
    </section>
  )
}

export default Reviews
