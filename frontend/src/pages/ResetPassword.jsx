import React, { useContext, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'react-toastify'
import { ShopContext } from '../Context/ShopContext'

function ResetPassword() {
  const { token: resetToken } = useParams()
  const { backendUrl, login, navigate } = useContext(ShopContext)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [saving, setSaving] = useState(false)
  // Set when the link turns out to be expired or already used
  const [linkProblem, setLinkProblem] = useState('')

  const onSubmit = async (event) => {
    event.preventDefault()
    if (password !== confirm) {
      toast.error("The passwords don't match")
      return
    }
    setSaving(true)
    try {
      const { data } = await axios.post(backendUrl + '/api/user/reset-password', { token: resetToken, password })
      if (data.success) {
        toast.success(data.message)
        await login(data.token)
        navigate('/', { replace: true })
      } else if (data.invalidLink || data.message.startsWith('token:')) {
        // Expired, already used, or mangled when copied
        setLinkProblem(data.message)
      } else {
        toast.error(data.message)
      }
    } catch (error) {
      toast.error(error.message)
    } finally {
      setSaving(false)
    }
  }

  const input = 'w-full px-3 py-2 border border-gray-800'

  return (
    <div className='flex flex-col items-center w-[90%] sm:max-w-96 m-auto mt-14 gap-4 text-gray-800'>
      <div className='inline-flex items-center gap-2 mb-2 mt-10'>
        <h1 className='prata-regular text-3xl'>New password</h1>
        <hr className='border-none h-[1.5px] w-8 bg-gray-800' />
      </div>

      {linkProblem ? (
        <div className='text-center'>
          <p className='mb-8'>{linkProblem}</p>
          <Link to='/forgot-password' className='bg-black text-white text-sm px-8 py-3'>SEND A NEW LINK</Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} className='w-full flex flex-col items-center gap-4'>
          <input type='password' value={password} onChange={(e) => setPassword(e.target.value)} className={input} placeholder='New password (at least 6 characters)' aria-label='New password' autoComplete='new-password' minLength={6} required />
          <input type='password' value={confirm} onChange={(e) => setConfirm(e.target.value)} className={input} placeholder='Type it again' aria-label='Confirm new password' autoComplete='new-password' minLength={6} required />
          <button disabled={saving} className='bg-black text-white font-light px-8 py-2 mt-2 cursor-pointer disabled:bg-gray-500'>
            {saving ? 'Saving…' : 'Save password'}
          </button>
        </form>
      )}
    </div>
  )
}

export default ResetPassword
