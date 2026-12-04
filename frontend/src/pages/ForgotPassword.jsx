import React, { useContext, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'react-toastify'
import { ShopContext } from '../Context/ShopContext'
import AuthCard, { AuthField } from '../Components/AuthCard'

function ForgotPassword() {
  const { backendUrl } = useContext(ShopContext)
  // The login page passes along any email already typed there
  const location = useLocation()
  const [email, setEmail] = useState(location.state?.email || '')
  const [sending, setSending] = useState(false)
  // The server's answer, shown once the request is sent
  const [sentMessage, setSentMessage] = useState('')

  const onSubmit = async (event) => {
    event.preventDefault()
    setSending(true)
    try {
      const { data } = await axios.post(backendUrl + '/api/user/forgot-password', { email })
      if (data.success) setSentMessage(data.message)
      else toast.error(data.message)
    } catch (error) {
      toast.error(error.message)
    } finally {
      setSending(false)
    }
  }

  return (
    <AuthCard title='Forgot password' subtitle={sentMessage ? null : "Enter the email you shop with and we'll send you a link to choose a new password."}>
      {sentMessage ? (
        <div className='text-center'>
          <p className='mb-2'>{sentMessage}</p>
          <p className='text-sm text-muted mb-8'>Not there? Check your spam folder, or try again in a minute.</p>
          <Link to='/login' className='btn btn-primary'>Back to login</Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} className='flex flex-col gap-4'>
          <AuthField label='Email' type='email' value={email} onChange={(e) => setEmail(e.target.value)} autoComplete='email' />
          <button disabled={sending} className='btn btn-primary w-full mt-2 py-3.5'>
            {sending ? 'Sending…' : 'Send reset link'}
          </button>
          <Link to='/login' className='text-sm link self-center'>Back to login</Link>
        </form>
      )}
    </AuthCard>
  )
}

export default ForgotPassword
