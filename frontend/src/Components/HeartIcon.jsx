// Outline heart, filled when the product is in the wishlist
function HeartIcon({ filled = false, className = 'w-5 h-5' }) {
  return (
    <svg viewBox='0 0 24 24' className={className} aria-hidden='true' fill={filled ? 'currentColor' : 'none'} stroke='currentColor' strokeWidth='1.8' strokeLinejoin='round'>
      <path d='M12 20.5s-7.5-4.6-9.3-9.4C1.5 7.8 3.6 4.5 7 4.5c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3.4 0 5.5 3.3 4.3 6.6-1.8 4.8-9.3 9.4-9.3 9.4z' />
    </svg>
  )
}

export default HeartIcon
