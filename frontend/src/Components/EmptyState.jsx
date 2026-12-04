// A centred message for empty or logged-out pages, with an optional button below
function EmptyState({ title, text, children }) {
  return (
    <div className='card mt-8 py-16 sm:py-20 px-6 text-center'>
      {title && <p className='font-display text-2xl sm:text-3xl mb-2'>{title}</p>}
      {text && <p className='text-muted max-w-md mx-auto'>{text}</p>}
      {children && <div className='mt-8 flex flex-wrap justify-center gap-3'>{children}</div>}
    </div>
  )
}

export default EmptyState
