import React, { useContext, useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import axios from 'axios'
import { ShopContext } from '../Context/ShopContext'
import { askStylist } from '../utils/stylist'
import { CloseIcon, SendIcon, SparkleIcon, StopIcon } from './Icons'

// The chat is kept for this browser tab, so it survives moving between pages
const SAVED = 'stylistChat'
const SUGGESTIONS = [
  'An outfit for a summer wedding under ₹3,000',
  'What goes with blue jeans?',
  'Warm clothes for kids',
]
// Pages where a chat would get in the way
const HIDDEN_ON = ['/placeorder', '/verify']

const readSaved = () => {
  try {
    return JSON.parse(sessionStorage.getItem(SAVED)) || []
  } catch {
    return []
  }
}

let nextId = 0
const newId = () => `${Date.now()}-${(nextId += 1)}`

// What the server needs to know about the chat so far: the words, and which cards each reply showed
const forServer = (messages) =>
  messages
    .filter((message) => message.role === 'user' || (message.content && !message.error))
    .map((message) =>
      message.role === 'user'
        ? { role: 'user', content: message.content }
        : { role: 'assistant', content: message.content, products: message.products.map((product) => product.id) },
    )

function ProductCard({ product, currency, onOpen }) {
  return (
    <Link to={`/product/${product.id}`} onClick={onOpen} className='group block rounded-xl border border-line bg-white p-2 hover:border-ink/40 transition-colors'>
      <div className='aspect-[4/5] overflow-hidden rounded-lg bg-sand'>
        {product.image && <img src={product.image} alt='' className='h-full w-full object-cover transition-transform group-hover:scale-105' loading='lazy' />}
      </div>
      <p className='mt-2 text-xs font-medium leading-snug line-clamp-2'>{product.name}</p>
      <p className='mt-0.5 text-xs'>
        <span className='font-semibold'>{currency}{product.price.toLocaleString('en-IN')}</span>
        {product.sizes.length > 0 && <span className='text-muted'> · {product.sizes.join(', ')}</span>}
      </p>
    </Link>
  )
}

function Reply({ message, currency, onRetry, onOpenProduct }) {
  return (
    <div className='flex flex-col gap-3'>
      {message.content && <p className='text-sm leading-relaxed whitespace-pre-line'>{message.content}</p>}
      {message.products.length > 0 && (
        <div className='grid grid-cols-2 gap-2'>
          {message.products.map((product) => <ProductCard key={product.id} product={product} currency={currency} onOpen={onOpenProduct} />)}
        </div>
      )}
      {message.pending && (
        <p className='flex items-center gap-2 text-xs text-muted'>
          <span className='flex gap-1' aria-hidden='true'>
            {[0, 1, 2].map((dot) => <span key={dot} className='h-1.5 w-1.5 rounded-full bg-accent animate-bounce' style={{ animationDelay: `${dot * 150}ms` }} />)}
          </span>
          {message.status || 'Thinking…'}
        </p>
      )}
      {message.stopped && <p className='text-xs text-muted'>Stopped.</p>}
      {message.error && (
        <p className='text-sm text-red-700'>
          {message.error}{' '}
          <button type='button' onClick={onRetry} className='link text-ink'>Try again</button>
        </p>
      )}
    </div>
  )
}

function Stylist() {
  const { backendUrl, token, currency } = useContext(ShopContext)
  const { pathname } = useLocation()
  const [enabled, setEnabled] = useState(false)
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState(readSaved)
  const [draft, setDraft] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const busy = messages.some((message) => message.pending)
  const controller = useRef(null)
  const launcher = useRef(null)
  const input = useRef(null)
  const log = useRef(null)
  const titleId = useId()

  // Only shown when the shop has the stylist switched on
  useEffect(() => {
    axios.get(`${backendUrl}/api/stylist/status`)
      .then(({ data }) => setEnabled(Boolean(data.enabled)))
      .catch(() => setEnabled(false))
  }, [backendUrl])

  useEffect(() => {
    // Replies still being written aren't kept
    sessionStorage.setItem(SAVED, JSON.stringify(messages.filter((message) => !message.pending)))
  }, [messages])

  // Keep the latest question at the top, with its answer and cards below it
  useEffect(() => {
    if (!open || !log.current) return
    const questions = log.current.querySelectorAll('[data-question]')
    const latest = questions[questions.length - 1]
    log.current.scrollTo({ top: latest ? latest.offsetTop - 16 : 0 })
  }, [messages, open])

  // Focus moves into the chat when it opens, and back to its button when it closes
  const wasOpen = useRef(false)
  useEffect(() => {
    if (open) input.current?.focus()
    else if (wasOpen.current) launcher.current?.focus()
    wasOpen.current = open
  }, [open])

  // Stop any answer in progress when the chat goes away
  useEffect(() => () => controller.current?.abort(), [])

  const close = () => setOpen(false)

  const updateReply = (id, change) =>
    setMessages((current) => current.map((message) => (message.id === id ? { ...message, ...change(message) } : message)))

  const send = async (history) => {
    const reply = { id: newId(), role: 'assistant', content: '', products: [], pending: true }
    setMessages([...history, reply])
    setAnnouncement('')
    const abort = new AbortController()
    controller.current = abort
    // Kept here too, to read the finished reply aloud
    let written = ''
    let shown = 0
    try {
      await askStylist({
        url: backendUrl,
        token,
        messages: forServer(history),
        signal: abort.signal,
        on: (event, data) => {
          if (event === 'status') updateReply(reply.id, () => ({ status: data.text }))
          if (event === 'text') {
            written += data.text
            updateReply(reply.id, (message) => ({ content: message.content + data.text, status: '' }))
          }
          if (event === 'products') {
            shown += data.products.length
            updateReply(reply.id, (message) => ({ products: [...message.products, ...data.products] }))
          }
          if (event === 'error') updateReply(reply.id, () => ({ error: data.message, pending: false }))
          if (event === 'done') {
            updateReply(reply.id, () => ({ pending: false }))
            setAnnouncement(`Stylist: ${written}${shown ? ` Showing ${shown} product${shown === 1 ? '' : 's'}.` : ''}`)
          }
        },
      })
      // The connection ended without a final word
      updateReply(reply.id, (message) => (message.pending ? { pending: false, error: message.content ? '' : "The stylist couldn't answer just now." } : {}))
    } catch (error) {
      if (abort.signal.aborted) {
        updateReply(reply.id, () => ({ pending: false, stopped: true }))
      } else {
        updateReply(reply.id, () => ({ pending: false, error: error.message === 'Failed to fetch' ? "Can't reach the shop. Check your connection." : error.message }))
      }
    } finally {
      if (controller.current === abort) controller.current = null
    }
  }

  const submit = (text) => {
    const content = text.trim()
    if (!content || busy) return
    setDraft('')
    send([...messages, { id: newId(), role: 'user', content }])
  }

  // Asks again after a failed reply
  const retry = () => send(messages.filter((message) => !message.error && !message.stopped))

  const startOver = () => {
    controller.current?.abort()
    setMessages([])
    setAnnouncement('')
    input.current?.focus()
  }

  // On phones the chat fills the screen, so get it out of the way when a product opens
  const onOpenProduct = () => {
    if (window.matchMedia('(max-width: 639px)').matches) setOpen(false)
  }

  if (!enabled || HIDDEN_ON.some((path) => pathname.toLowerCase().startsWith(path))) return null

  return (
    <>
      {!open && (
        <button
          ref={launcher}
          type='button'
          onClick={() => setOpen(true)}
          className='stylist-launcher fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 inline-flex items-center gap-2 rounded-full bg-ink text-paper shadow-lg shadow-ink/20 h-14 w-14 sm:w-auto justify-center sm:px-5 text-sm font-semibold hover:bg-gray-700 transition-colors cursor-pointer'
          aria-label='Ask our stylist'
        >
          <SparkleIcon className='w-5 h-5 text-[#e7a07b]' />
          <span className='hidden sm:inline'>Ask our stylist</span>
        </button>
      )}

      {open && (
        <section
          role='dialog'
          aria-labelledby={titleId}
          onKeyDown={(event) => event.key === 'Escape' && close()}
          className='fixed inset-0 z-50 flex flex-col bg-paper sm:inset-auto sm:bottom-6 sm:right-6 sm:w-[400px] sm:h-[min(640px,calc(100dvh-3rem))] sm:rounded-2xl sm:border sm:border-line sm:shadow-2xl sm:shadow-ink/15 overflow-hidden'
        >
          <div className='flex items-center gap-3 px-4 py-3 border-b border-line bg-white'>
            <span className='flex h-9 w-9 items-center justify-center rounded-full bg-accent-soft text-accent' aria-hidden='true'>
              <SparkleIcon className='w-5 h-5' />
            </span>
            <div className='flex-1 min-w-0'>
              <h2 id={titleId} className='font-display text-lg leading-tight'>Stylist</h2>
              <p className='text-xs text-muted'>AI suggestions from our shop</p>
            </div>
            {messages.length > 0 && <button type='button' onClick={startOver} className='btn btn-ghost btn-sm'>Start over</button>}
            <button type='button' onClick={close} className='flex h-9 w-9 items-center justify-center rounded-full hover:bg-sand cursor-pointer' aria-label='Close the stylist'>
              <CloseIcon className='w-5 h-5' />
            </button>
          </div>

          <div ref={log} className='relative flex-1 overflow-y-auto px-4 py-5 flex flex-col gap-5'>
            {messages.length === 0 && (
              <div className='flex flex-col gap-4'>
                <p className='text-sm leading-relaxed'>
                  Hi! I can find clothes from our shop for you and help put outfits together. What are you shopping for?
                </p>
                <div className='flex flex-col items-start gap-2'>
                  {SUGGESTIONS.map((suggestion) => (
                    <button key={suggestion} type='button' onClick={() => submit(suggestion)} className='rounded-full border border-line bg-white px-3.5 py-2 text-left text-xs hover:border-ink/40 transition-colors cursor-pointer'>
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((message) =>
              message.role === 'user' ? (
                <p key={message.id} data-question className='self-end max-w-[85%] rounded-2xl rounded-br-md bg-ink text-paper px-4 py-2.5 text-sm whitespace-pre-line'>
                  {message.content}
                </p>
              ) : (
                <Reply key={message.id} message={message} currency={currency} onRetry={retry} onOpenProduct={onOpenProduct} />
              ),
            )}
          </div>
          <p className='sr-only' aria-live='polite'>{announcement}</p>

          <form
            onSubmit={(event) => {
              event.preventDefault()
              submit(draft)
            }}
            className='border-t border-line bg-white px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]'
          >
            <div className='flex items-center gap-2'>
              <input
                ref={input}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                maxLength={1000}
                placeholder='Ask for an outfit, a size, an occasion…'
                aria-label='Message the stylist'
                className='field rounded-full'
              />
              {busy ? (
                <button type='button' onClick={() => controller.current?.abort()} className='flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-ink/20 hover:border-ink cursor-pointer' aria-label='Stop the answer'>
                  <StopIcon className='w-4 h-4' />
                </button>
              ) : (
                <button type='submit' disabled={!draft.trim()} className='flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink text-paper hover:bg-gray-700 disabled:bg-gray-300 cursor-pointer disabled:cursor-not-allowed' aria-label='Send'>
                  <SendIcon className='w-4 h-4' />
                </button>
              )}
            </div>
            <p className='mt-2 px-1 text-[11px] text-muted'>The stylist can make mistakes. Check sizes and details on the product page.</p>
          </form>
        </section>
      )}
    </>
  )
}

export default Stylist
