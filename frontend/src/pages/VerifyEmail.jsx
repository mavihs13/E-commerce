import React, { useContext, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import axios from 'axios'
import { ShopContext } from '../Context/ShopContext'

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
    <div className='border-t py-24 text-center'>
      {!result && <p className='text-gray-500'>Confirming your email…</p>}
      {result?.success && (
        <>
          <p className='text-2xl mb-3'>Email confirmed</p>
          <p className='text-gray-500 mb-8'>Thank you! You can now place orders.</p>
          <Link to='/collection' className='bg-black text-white text-sm px-8 py-3'>START SHOPPING</Link>
        </>
      )}
      {result && !result.success && (
        <>
          <p className='text-2xl mb-3'>This link didn't work</p>
          <p className='text-gray-500 mb-8'>{result.message}</p>
          <Link to={token ? '/profile' : '/login'} className='bg-black text-white text-sm px-8 py-3'>
            {token ? 'GO TO MY ACCOUNT' : 'LOG IN'}
          </Link>
        </>
      )}
    </div>
  )
}

export default VerifyEmail
