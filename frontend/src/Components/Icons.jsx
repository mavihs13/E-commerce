// Line icons drawn on a 24px grid. They take the text colour, so style them with text-* classes.
function Icon({ className = 'w-5 h-5', children, strokeWidth = 1.7 }) {
  return (
    <svg viewBox='0 0 24 24' className={className} aria-hidden='true' fill='none' stroke='currentColor' strokeWidth={strokeWidth} strokeLinecap='round' strokeLinejoin='round'>
      {children}
    </svg>
  )
}

export const TagIcon = (props) => (
  <Icon {...props}><path d='M3.5 12.1V4.5a1 1 0 0 1 1-1h7.6a1 1 0 0 1 .7.3l7.7 7.7a1 1 0 0 1 0 1.4l-7.6 7.6a1 1 0 0 1-1.4 0l-7.7-7.7a1 1 0 0 1-.3-.7Z' /><circle cx='8' cy='8' r='1.4' /></Icon>
)

export const SearchIcon = (props) => (
  <Icon {...props}><circle cx='11' cy='11' r='6.5' /><path d='m16 16 4.5 4.5' /></Icon>
)

export const UserIcon = (props) => (
  <Icon {...props}><circle cx='12' cy='8' r='3.75' /><path d='M4.5 20.25c1.2-3.6 4-5.25 7.5-5.25s6.3 1.65 7.5 5.25' /></Icon>
)

export const BellIcon = (props) => (
  <Icon {...props}><path d='M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9' /><path d='M10 21h4' /></Icon>
)

export const BagIcon = (props) => (
  <Icon {...props}><path d='M5.25 8.25h13.5l-1 12H6.25z' /><path d='M9 10.5V7a3 3 0 0 1 6 0v3.5' /></Icon>
)

export const MenuIcon = (props) => (
  <Icon {...props}><path d='M4 7h16M4 12h16M4 17h10' /></Icon>
)

export const CloseIcon = (props) => (
  <Icon {...props}><path d='m6 6 12 12M18 6 6 18' /></Icon>
)

export const ArrowRightIcon = (props) => (
  <Icon {...props}><path d='M4.5 12h15M13.5 6l6 6-6 6' /></Icon>
)

export const ChevronDownIcon = (props) => (
  <Icon {...props}><path d='m6 9 6 6 6-6' /></Icon>
)

export const TrashIcon = (props) => (
  <Icon {...props}><path d='M4.5 6.75h15M9.75 6.75V4.5h4.5v2.25M6.75 6.75l.75 12.75h9l.75-12.75' /></Icon>
)

export const TruckIcon = (props) => (
  <Icon {...props}><path d='M2.75 6.25h11v10h-11zM13.75 9.75h4l2.5 3v3.5h-6.5' /><circle cx='7' cy='17.5' r='1.75' /><circle cx='17' cy='17.5' r='1.75' /></Icon>
)

export const ReturnIcon = (props) => (
  <Icon {...props}><path d='M9 14.25 4.5 9.75 9 5.25' /><path d='M4.5 9.75h10.25a4.75 4.75 0 0 1 0 9.5H11' /></Icon>
)

export const ShieldIcon = (props) => (
  <Icon {...props}><path d='M12 3.25 19.25 6v5.5c0 4.5-3.1 8-7.25 9.25C7.85 19.5 4.75 16 4.75 11.5V6z' /><path d='m9 12 2.25 2.25L15.5 10' /></Icon>
)

export const ChatIcon = (props) => (
  <Icon {...props}><path d='M4.75 5.75h14.5v10H10l-4.25 3.5v-3.5h-1z' /></Icon>
)

export const FilterIcon = (props) => (
  <Icon {...props}><path d='M4 7h10M18 7h2M4 17h4M12 17h8' /><circle cx='16' cy='7' r='2' /><circle cx='10' cy='17' r='2' /></Icon>
)

export const SparkleIcon = (props) => (
  <Icon {...props}><path d='M12 3.5c.5 3.9 2.6 6 6.5 6.5-3.9.5-6 2.6-6.5 6.5-.5-3.9-2.6-6-6.5-6.5 3.9-.5 6-2.6 6.5-6.5Z' /><path d='M18.5 15.5c.2 1.6 1 2.4 2.5 2.5-1.5.2-2.3 1-2.5 2.5-.2-1.5-1-2.3-2.5-2.5 1.5-.1 2.3-.9 2.5-2.5Z' /></Icon>
)

export const SendIcon = (props) => (
  <Icon {...props}><path d='M12 19V5' /><path d='m6 11 6-6 6 6' /></Icon>
)

export const StopIcon = (props) => (
  <Icon {...props}><rect x='7' y='7' width='10' height='10' rx='1.5' /></Icon>
)
