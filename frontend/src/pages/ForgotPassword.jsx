import React, { useContext, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'react-toastify'
import { ShopContext } from '../Context/ShopContext'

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
    <div className='flex flex-col items-center w-[90%] sm:max-w-96 m-auto mt-14 gap-4 text-gray-800'>
      <div className='inline-flex items-center gap-2 mb-2 mt-10'>
        <h1 className='prata-regular text-3xl'>Forgot password</h1>
        <hr className='border-none h-[1.5px] w-8 bg-gray-800' />
      </div>

      {sentMessage ? (
        <div className='text-center'>
          <p className='mb-2'>{sentMessage}</p>
          <p className='text-sm text-gray-500 mb-8'>Not there? Check your spam folder, or try again in a minute.</p>
          <Link to='/login' className='bg-black text-white text-sm px-8 py-3'>BACK TO LOGIN</Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} className='w-full flex flex-col items-center gap-4'>
          <p className='text-sm text-gray-500 text-center'>Enter the email you shop with and we'll send you a link to choose a new password.</p>
          <input
            type='email'
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className='w-full px-3 py-2 border border-gray-800'
            placeholder='Email'
            aria-label='Email'
            autoComplete='email'
            required
          />
          <button disabled={sending} className='bg-black text-white font-light px-8 py-2 mt-2 cursor-pointer disabled:bg-gray-500'>
            {sending ? 'Sending…' : 'Send reset link'}
          </button>
          <Link to='/login' className='text-sm hover:underline'>Back to login</Link>
        </form>
      )}
    </div>
  )
}

export default ForgotPassword
