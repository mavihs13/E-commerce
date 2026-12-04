import React from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { useOnline } from '../utils/install'

// Bars under the header for the installable app: when the shopper is offline, and when a new
// version of the store has downloaded (it waits for them, so nobody is reloaded mid-checkout)
function AppStatus() {
  const online = useOnline()
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError: (error) => console.log('Offline support could not start:', error),
  })

  return (
    <>
      {!online && (
        <div role='status' className='bg-amber-50 text-amber-900 border-b border-amber-200'>
          <p className='page py-2.5 text-sm text-center'>
            You're offline. You can still look around products you've seen; checkout and your account need a connection.
          </p>
        </div>
      )}
      {needRefresh && (
        <div role='status' className='bg-accent-soft border-b border-line'>
          <div className='page py-2.5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm'>
            <p>A new version of the store is ready.</p>
            <div className='flex gap-2'>
              <button type='button' onClick={() => updateServiceWorker(true)} className='btn btn-primary btn-sm'>Refresh</button>
              <button type='button' onClick={() => setNeedRefresh(false)} className='btn btn-ghost btn-sm'>Later</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default AppStatus
