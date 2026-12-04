// Heading used at the top of pages and sections: an optional small line above, the
// heading in the display serif, and an optional sentence below.
const SIZES = {
  page: 'text-3xl sm:text-4xl',
  section: 'text-2xl sm:text-3xl',
  small: 'text-xl',
}

const Title = ({ eyebrow, title, subtitle, as: Tag = 'h2', size = 'section', center = false, className = '', children }) => {
  return (
    <div className={`${center ? 'text-center mx-auto' : ''} ${className}`}>
      {eyebrow && <p className='eyebrow mb-2'>{eyebrow}</p>}
      <Tag className={`font-display font-normal text-ink leading-tight ${SIZES[size]}`}>{title}</Tag>
      {subtitle && <p className={`mt-2 text-sm sm:text-base text-muted max-w-xl ${center ? 'mx-auto' : ''}`}>{subtitle}</p>}
      {children}
    </div>
  )
}

export default Title
