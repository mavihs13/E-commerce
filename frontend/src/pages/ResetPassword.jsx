import React, { useContext, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'react-toastify'
import { ShopContext } from '../Context/ShopContext'
import AuthCard, { AuthField } from '../Components/AuthCard'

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

  return (
    <AuthCard title='Choose a new password' subtitle={linkProblem ? null : 'Use at least 6 characters.'}>
      {linkProblem ? (
        <div className='text-center'>
          <p className='mb-8'>{linkProblem}</p>
          <Link to='/forgot-password' className='btn btn-primary'>Send a new link</Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} className='flex flex-col gap-4'>
          <AuthField label='New password' type='password' value={password} onChange={(e) => setPassword(e.target.value)} autoComplete='new-password' minLength={6} />
          <AuthField label='Confirm new password' type='password' value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete='new-password' minLength={6} />
          <button disabled={saving} className='btn btn-primary w-full mt-2 py-3.5'>
            {saving ? 'Saving…' : 'Save password'}
          </button>
        </form>
      )}
    </AuthCard>
  )
}

export default ResetPassword
