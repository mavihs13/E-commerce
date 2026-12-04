// The narrow centred card used by the login and password pages
function AuthCard({ eyebrow, title, subtitle, children }) {
  return (
    <div className='py-12 sm:py-16'>
      <div className='card mx-auto w-full max-w-md px-6 py-9 sm:px-10 sm:py-11'>
        {eyebrow && <p className='eyebrow text-center mb-2'>{eyebrow}</p>}
        <h1 className='font-display text-3xl text-center'>{title}</h1>
        {subtitle && <p className='text-sm text-muted text-center mt-2'>{subtitle}</p>}
        <div className='mt-8'>{children}</div>
      </div>
    </div>
  )
}

// A labelled input for these forms
export function AuthField({ label, ...props }) {
  return (
    <label className='flex flex-col gap-1.5'>
      <span className='label'>{label}</span>
      <input className='field' aria-label={label} required {...props} />
    </label>
  )
}

export default AuthCard
