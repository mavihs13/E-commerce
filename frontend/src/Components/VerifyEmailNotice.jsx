import React, { useContext, useState } from 'react'
import axios from 'axios'
import { toast } from 'react-toastify'
import { ShopContext } from '../Context/ShopContext'

// Asks a customer who hasn't confirmed their email yet to do so. Renders nothing otherwise.
function VerifyEmailNotice({ className = '' }) {
  const { profile, token, backendUrl } = useContext(ShopContext)
  const [sending, setSending] = useState(false)

  if (!profile || profile.emailVerified) return null

  const resend = async () => {
    setSending(true)
    try {
      const { data } = await axios.post(backendUrl + '/api/user/resend-verification', {}, { headers: { token } })
      if (data.success) toast.success(data.message)
      else toast.error(data.message)
    } catch (error) {
      toast.error(error.message)
    } finally {
      setSending(false)
    }
  }

  return (
    <div className={`rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-sm px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${className}`} role='status'>
      <p>Confirm your email to place orders. We sent a link to <b>{profile.email}</b>.</p>
      <button type='button' onClick={resend} disabled={sending} className='link font-semibold disabled:opacity-50'>
        {sending ? 'Sending…' : 'Send the link again'}
      </button>
    </div>
  )
}

export default VerifyEmailNotice
