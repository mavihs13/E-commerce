import React, { useContext, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import axios from 'axios'
import { ShopContext } from '../Context/ShopContext'
import ResendVerificationForm from '../Components/ResendVerificationForm'

// Opened from the link in the confirmation email
function VerifyEmail() {
  const { token: verifyToken } = useParams()
  const { backendUrl, token, loadProfile } = useContext(ShopContext)
  const [result, setResult] = useState(null)
  // Links work once, so never send the same one twice
  const sent = useRef(null)

  useEffect(() => {
    if (sent.current === verifyToken) return
    sent.current = verifyToken
    axios.post(backendUrl + '/api/user/verify-email', { token: verifyToken })
      .then(({ data }) => setResult(data))
      .catch((error) => setResult({ success: false, message: error.message }))
  }, [backendUrl, verifyToken])

  // Show the confirmed status in the rest of the store straight away
  useEffect(() => {
    if (result?.success && token) loadProfile(token)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result])

  return (
    <div className='py-12'>
      <div className='card max-w-lg mx-auto px-6 py-14 text-center'>
        {!result && (
          <div className='flex flex-col items-center gap-4'>
            <span className='w-8 h-8 border-2 border-gray-300 border-t-ink rounded-full animate-spin' aria-hidden='true' />
            <p className='text-muted' role='status'>Confirming your email…</p>
          </div>
        )}
        {result?.success && (
          <>
            <h1 className='font-display text-3xl mb-3'>Email confirmed</h1>
            <p className='text-muted mb-8'>Thank you! You can now place orders.</p>
            <Link to='/collection' className='btn btn-primary'>Start shopping</Link>
          </>
        )}
        {result && !result.success && (
          <>
            <h1 className='font-display text-3xl mb-3'>This link didn't work</h1>
            <p className='text-muted mb-8'>{result.message}</p>
            <ResendVerificationForm />
            <Link to={token ? '/profile' : '/login'} className='btn btn-primary mt-4'>
              {token ? 'Go to my account' : 'Log in'}
            </Link>
          </>
        )}
      </div>
    </div>
  )
}

export default VerifyEmail
