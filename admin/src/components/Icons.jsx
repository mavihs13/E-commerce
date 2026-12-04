// Line icons drawn on a 24px grid, the same style as the storefront's.
// They take the text colour, so style them with text-* classes.
function Icon({ className = 'w-5 h-5', children, strokeWidth = 1.7 }) {
  return (
    <svg viewBox='0 0 24 24' className={className} aria-hidden='true' fill='none' stroke='currentColor' strokeWidth={strokeWidth} strokeLinecap='round' strokeLinejoin='round'>
      {children}
    </svg>
  )
}

export const OrdersIcon = (props) => (
  <Icon {...props}><path d='M4 7.5 12 3.5l8 4v9l-8 4-8-4z' /><path d='m4 7.5 8 4 8-4M12 11.5v9' /></Icon>
)

export const ProductsIcon = (props) => (
  <Icon {...props}><path d='M8.5 4 12 6l3.5-2 4.5 3-2 3.5-1.5-.75V20h-9V9.75L6 10.5 4 7z' /></Icon>
)

export const PlusIcon = (props) => (
  <Icon {...props}><path d='M12 5v14M5 12h14' /></Icon>
)

export const TagIcon = (props) => (
  <Icon {...props}><path d='M3.5 12.1V4.5a1 1 0 0 1 1-1h7.6a1 1 0 0 1 .7.3l7.7 7.7a1 1 0 0 1 0 1.4l-7.6 7.6a1 1 0 0 1-1.4 0l-7.7-7.7a1 1 0 0 1-.3-.7Z' /><circle cx='8' cy='8' r='1.4' /></Icon>
)

export const LogoutIcon = (props) => (
  <Icon {...props}><path d='M14 4.5H6.5v15H14' /><path d='M10.5 12h9M16.5 8.5 20 12l-3.5 3.5' /></Icon>
)

export const BellIcon = (props) => (
  <Icon {...props}><path d='M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9' /><path d='M10 21h4' /></Icon>
)

export const SearchIcon = (props) => (
  <Icon {...props}><circle cx='11' cy='11' r='6.5' /><path d='m16 16 4.5 4.5' /></Icon>
)

export const PencilIcon = (props) => (
  <Icon {...props}><path d='m15.5 5 3.5 3.5L8.5 19H5v-3.5z' /><path d='m13.5 7 3.5 3.5' /></Icon>
)

export const TrashIcon = (props) => (
  <Icon {...props}><path d='M4.5 6.75h15M9.75 6.75V4.5h4.5v2.25M6.75 6.75l.75 12.75h9l.75-12.75' /></Icon>
)

export const ImageIcon = (props) => (
  <Icon {...props}><rect x='3.5' y='4.5' width='17' height='15' rx='2.5' /><circle cx='9' cy='10' r='1.75' /><path d='m4 17 5-4.5 3.5 3 3-2.5L20 17' /></Icon>
)

export const ArrowLeftIcon = (props) => (
  <Icon {...props}><path d='M19.5 12h-15M10.5 6l-6 6 6 6' /></Icon>
)

export const CloseIcon = (props) => (
  <Icon {...props}><path d='m6 6 12 12M18 6 6 18' /></Icon>
)

// The store's name, set like the storefront header
export function Wordmark({ className = '' }) {
  return (
    <span className={`font-display text-2xl tracking-tight text-ink ${className}`}>
      Z<span className='text-accent'>·</span>Collections
    </span>
  )
}
