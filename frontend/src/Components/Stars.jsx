// Star ratings, drawn in the accent colour

const STAR_PATH = 'M12 2.8l2.75 5.95 6.5.7-4.85 4.4 1.36 6.4L12 17l-5.76 3.25 1.36-6.4-4.85-4.4 6.5-.7z'

export function StarGlyph({ className = 'w-4 h-4', filled = true }) {
  return (
    <svg viewBox='0 0 24 24' className={className} aria-hidden='true'>
      <path d={STAR_PATH} fill={filled ? 'currentColor' : 'none'} stroke='currentColor' strokeWidth='1.5' strokeLinejoin='round' />
    </svg>
  )
}

// Five stars filled to the rating, e.g. 4.3 fills four and a third
export function Stars({ value, className = 'w-4 h-4', label = true }) {
  const percent = Math.max(0, Math.min(100, (value / 5) * 100))
  const row = (filled) => Array.from({ length: 5 }, (_, index) => <StarGlyph key={index} className={`${className} shrink-0`} filled={filled} />)
  return (
    <span
      className='relative inline-flex text-accent'
      role={label ? 'img' : undefined}
      aria-label={label ? `Rated ${value} out of 5` : undefined}
      aria-hidden={label ? undefined : 'true'}
    >
      <span className='flex gap-0.5 text-accent/30'>{row(true)}</span>
      <span className='absolute inset-0 flex gap-0.5 overflow-hidden' style={{ width: `${percent}%` }}>{row(true)}</span>
    </span>
  )
}

// "★ 4.3 (12)" under a product card
export function RatingBadge({ rating, count }) {
  if (!count) return null
  return (
    <p className='flex items-center gap-1 text-xs text-muted'>
      <StarGlyph className='w-3.5 h-3.5 text-accent' />
      <span className='font-semibold text-ink'>{Number(rating).toFixed(1)}</span>
      <span>({count})</span>
      <span className='sr-only'>{`, rated ${rating} out of 5 from ${count} review${count === 1 ? '' : 's'}`}</span>
    </p>
  )
}
