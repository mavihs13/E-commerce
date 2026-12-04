// Previous / next with "Page 2 of 5" between them
function Pager({ page, pages, onChange, className = 'mt-8' }) {
  if (pages <= 1) return null
  return (
    <nav className={`flex items-center justify-center gap-2 text-sm ${className}`} aria-label='Pages'>
      <button type='button' onClick={() => onChange(page - 1)} disabled={page <= 1} className='btn btn-outline btn-sm'>Prev</button>
      <span className='px-3 text-muted'>Page {page} of {pages}</span>
      <button type='button' onClick={() => onChange(page + 1)} disabled={page >= pages} className='btn btn-outline btn-sm'>Next</button>
    </nav>
  )
}

export default Pager
