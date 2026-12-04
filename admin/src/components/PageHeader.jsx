// Title row at the top of each admin page, with an optional note and actions on the right
function PageHeader({ title, note, children }) {
  return (
    <div className='flex flex-wrap items-end justify-between gap-4 mb-6 sm:mb-8'>
      <div>
        <h1 className='font-display text-3xl sm:text-4xl leading-tight'>{title}</h1>
        {note && <p className='text-sm text-muted mt-1'>{note}</p>}
      </div>
      {children && <div className='flex flex-wrap items-center gap-2'>{children}</div>}
    </div>
  )
}

export default PageHeader
