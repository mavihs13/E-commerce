import React, { useContext, useState } from 'react'
import axios from 'axios'
import { ShopContext } from '../Context/ShopContext'
import { AuthField } from './AuthCard'

function ResendVerificationForm({ initialEmail = '', onBack }) {
  const { backendUrl } = useContext(ShopContext)
  const [email, setEmail] = useState(initialEmail)
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)

  const resend = async (event) => {
    event.preventDefault()
    setSending(true)
    setMessage('')
    try {
      const { data } = await axios.post(backendUrl + '/api/user/resend-verification', { email })
      setMessage(data.message)
    } catch (error) {
      setMessage(error?.response?.data?.message || error.message || 'Unable to send a verification link right now.')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className='flex flex-col gap-4'>
      <form onSubmit={resend} className='flex flex-col gap-4'>
        <AuthField
          label='Email'
          onChange={(event) => setEmail(event.target.value)}
          value={email}
          type='email'
          autoComplete='email'
          required
        />
        <button className='btn btn-primary w-full' type='submit' disabled={sending}>
          {sending ? 'Sending…' : 'Send verification email'}
        </button>
      </form>
      {message && <p className='text-sm text-muted' role='status'>{message}</p>}
      {onBack && (
        <button type='button' onClick={onBack} className='link text-sm'>
          Back to sign in
        </button>
      )}
    </div>
  )
}

export default ResendVerificationForm
