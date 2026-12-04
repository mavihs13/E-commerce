import { Link } from 'react-router-dom'

// Shown for any address the store doesn't have
function NotFound() {
  return (
    <div className='py-20 sm:py-28 text-center'>
      <p className='eyebrow'>Error 404</p>
      <h1 className='font-display text-4xl sm:text-5xl mt-3 mb-4'>This page doesn't exist</h1>
      <p className='text-muted max-w-md mx-auto mb-10'>The link may be old or mistyped. Try the shop, or start again from the home page.</p>
      <div className='flex flex-wrap justify-center gap-3'>
        <Link to='/collection' className='btn btn-primary'>Browse the shop</Link>
        <Link to='/' className='btn btn-outline'>Go to the home page</Link>
      </div>
    </div>
  )
}

export default NotFound
