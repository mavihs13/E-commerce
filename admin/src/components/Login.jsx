import axios from 'axios'
import React, { useState } from 'react'
import { apiUrl } from '../utils/backendUrl'
import { toast } from 'react-toastify'
import { apiError } from '../utils/apiError'
import { Wordmark } from './Icons'

const Login = ({ setToken }) => {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)

  const onSubmit = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      const response = await axios.post(apiUrl('/api/user/admin'), { email, password })
      if (response.data.success) {
        setToken(response.data.token)
      } else {
        toast.error(response.data.message)
      }
    } catch (error) {
      console.log(error)
      toast.error(apiError(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className='min-h-screen flex flex-col items-center justify-center px-4 py-12'>
      <Wordmark className='text-3xl mb-8' />
      <div className='card w-full max-w-sm p-7 sm:p-8'>
        <p className='eyebrow'>Admin</p>
        <h1 className='font-display text-3xl mt-2 mb-1'>Sign in</h1>
        <p className='text-sm text-muted mb-6'>Manage products, stock and orders.</p>
        <form onSubmit={onSubmit} className='flex flex-col gap-4'>
          <label className='flex flex-col gap-1.5'>
            <span className='label'>Email</span>
            <input onChange={(e) => setEmail(e.target.value)} value={email} className='field' type='email' autoComplete='username' placeholder='you@store.com' required />
          </label>
          <label className='flex flex-col gap-1.5'>
            <span className='label'>Password</span>
            <input onChange={(e) => setPassword(e.target.value)} value={password} className='field' type='password' autoComplete='current-password' required />
          </label>
          <button className='btn btn-primary w-full mt-2' type='submit' disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  )
}

export default Login
