import React, { useContext, useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'react-toastify'
import { ShopContext } from '../Context/ShopContext'
import Title from '../Components/Title'
import AddressFields from '../Components/AddressFields'
import VerifyEmailNotice from '../Components/VerifyEmailNotice'
import { EMPTY_ADDRESS, pickAddress, formatAddress } from '../utils/address'

// Posts to the API with the login token; shows the server's error, if any.
// Returns the response data when it succeeded, otherwise null.
const useAccountApi = () => {
  const { backendUrl, token } = useContext(ShopContext)
  return async (path, body) => {
    try {
      const { data } = await axios.post(backendUrl + path, body, { headers: { token } })
      if (data.success) return data
      if (!data.authFailed) toast.error(data.message)
    } catch (error) {
      toast.error(error.message)
    }
    return null
  }
}

function Section({ title, children }) {
  return (
    <section className='border px-5 py-5 sm:px-6'>
      <h2 className='font-medium mb-4'>{title}</h2>
      {children}
    </section>
  )
}

function AccountDetails() {
  const { profile, setProfile } = useContext(ShopContext)
  const call = useAccountApi()
  const [name, setName] = useState(profile.name)
  const [saving, setSaving] = useState(false)

  const save = async (event) => {
    event.preventDefault()
    setSaving(true)
    const data = await call('/api/user/profile/update', { name })
    if (data) {
      toast.success(data.message)
      setProfile((current) => ({ ...current, name: name.trim() }))
    }
    setSaving(false)
  }

  return (
    <Section title='Account details'>
      <form onSubmit={save} className='flex flex-col gap-3 text-sm'>
        <label className='flex flex-col gap-1 sm:max-w-md'>
          <span className='text-gray-500'>Name</span>
          <div className='flex gap-2'>
            <input value={name} onChange={(e) => setName(e.target.value)} className='border border-gray-300 rounded py-1.5 px-3 flex-1 min-w-0' autoComplete='name' required maxLength={100} />
            <button disabled={saving || name.trim() === profile.name || !name.trim()} className='border border-black px-4 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed'>
              Save
            </button>
          </div>
        </label>
        <div className='flex flex-col gap-1'>
          <span className='text-gray-500'>Email</span>
          <p className='flex items-center gap-2 py-1.5'>
            {profile.email}
            {profile.emailVerified
              ? <span className='text-xs text-green-700 bg-green-50 px-2 py-0.5'>Confirmed</span>
              : <span className='text-xs text-amber-800 bg-amber-50 px-2 py-0.5'>Not confirmed</span>}
          </p>
        </div>
      </form>
    </Section>
  )
}

function AddressBook() {
  const { profile, setProfile } = useContext(ShopContext)
  const call = useAccountApi()
  // 'new', the id of the address being edited, or null
  const [editing, setEditing] = useState(null)
  const [draft, setDraft] = useState(EMPTY_ADDRESS)
  const [busy, setBusy] = useState(false)

  const addresses = profile.addresses

  const run = async (path, body) => {
    setBusy(true)
    const data = await call(path, body)
    if (data) setProfile((current) => ({ ...current, addresses: data.addresses }))
    setBusy(false)
    return data
  }

  const startEditing = (address) => {
    setEditing(address ? address._id : 'new')
    setDraft(address ? pickAddress(address) : { ...EMPTY_ADDRESS, email: profile.email })
  }

  const save = async (event) => {
    event.preventDefault()
    const data = editing === 'new'
      ? await run('/api/user/address/add', { address: draft })
      : await run('/api/user/address/update', { id: editing, address: draft })
    if (data) {
      toast.success(data.message)
      setEditing(null)
    }
  }

  const remove = async (address) => {
    if (!window.confirm(`Remove the address at ${address.street}?`)) return
    const data = await run('/api/user/address/remove', { id: address._id })
    if (data && editing === address._id) setEditing(null)
  }

  return (
    <Section title='Saved addresses'>
      {addresses.length === 0 && editing !== 'new' && (
        <p className='text-sm text-gray-500 mb-4'>No saved addresses yet. Save one here, or tick "Save this address" at checkout.</p>
      )}

      <div className='flex flex-col gap-3'>
        {addresses.map((address, index) => (
          <div key={address._id} className='border border-gray-200 px-4 py-3 text-sm'>
            {editing === address._id ? (
              <form onSubmit={save} className='flex flex-col gap-4'>
                <AddressFields value={draft} onChange={(name, value) => setDraft((d) => ({ ...d, [name]: value }))} />
                <div className='flex gap-2'>
                  <button disabled={busy} className='bg-black text-white px-5 py-2 cursor-pointer disabled:bg-gray-500'>Save</button>
                  <button type='button' onClick={() => setEditing(null)} className='border px-5 py-2 cursor-pointer'>Cancel</button>
                </div>
              </form>
            ) : (
              <div className='flex flex-col sm:flex-row sm:items-start justify-between gap-3'>
                <div>
                  <p className='font-medium flex items-center gap-2'>
                    {address.firstName} {address.lastName}
                    {index === 0 && <span className='text-xs font-normal bg-gray-100 px-2 py-0.5'>Default</span>}
                  </p>
                  <p className='text-gray-600'>{formatAddress(address)}</p>
                  <p className='text-gray-500'>{address.phone} · {address.email}</p>
                </div>
                <div className='flex gap-4 flex-shrink-0'>
                  {index > 0 && (
                    <button type='button' disabled={busy} onClick={() => run('/api/user/address/default', { id: address._id })} className='underline cursor-pointer'>Make default</button>
                  )}
                  <button type='button' onClick={() => startEditing(address)} className='underline cursor-pointer'>Edit</button>
                  <button type='button' disabled={busy} onClick={() => remove(address)} className='underline cursor-pointer text-red-600'>Remove</button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {editing === 'new' ? (
        <form onSubmit={save} className='flex flex-col gap-4 mt-4 border border-gray-200 px-4 py-4 text-sm'>
          <p className='font-medium'>New address</p>
          <AddressFields value={draft} onChange={(name, value) => setDraft((d) => ({ ...d, [name]: value }))} />
          <div className='flex gap-2'>
            <button disabled={busy} className='bg-black text-white px-5 py-2 cursor-pointer disabled:bg-gray-500'>Save address</button>
            <button type='button' onClick={() => setEditing(null)} className='border px-5 py-2 cursor-pointer'>Cancel</button>
          </div>
        </form>
      ) : (
        addresses.length < 10 && (
          <button type='button' onClick={() => startEditing(null)} className='mt-4 text-sm border border-black px-4 py-2 cursor-pointer hover:bg-black hover:text-white'>
            + Add an address
          </button>
        )
      )}
    </Section>
  )
}

function ChangePassword() {
  const { login } = useContext(ShopContext)
  const call = useAccountApi()
  const [fields, setFields] = useState({ currentPassword: '', newPassword: '', confirm: '' })
  const [saving, setSaving] = useState(false)

  const set = (name) => (event) => setFields((f) => ({ ...f, [name]: event.target.value }))

  const save = async (event) => {
    event.preventDefault()
    if (fields.newPassword !== fields.confirm) {
      toast.error("The new passwords don't match")
      return
    }
    setSaving(true)
    const data = await call('/api/user/change-password', { currentPassword: fields.currentPassword, newPassword: fields.newPassword })
    if (data) {
      toast.success('Password changed. Other devices have been logged out.')
      setFields({ currentPassword: '', newPassword: '', confirm: '' })
      // Old login tokens stop working, so keep this session with the new one
      await login(data.token)
    }
    setSaving(false)
  }

  const input = 'border border-gray-300 rounded py-1.5 px-3 w-full'

  return (
    <Section title='Change password'>
      <form onSubmit={save} className='flex flex-col gap-3 text-sm sm:max-w-sm'>
        <input type='password' value={fields.currentPassword} onChange={set('currentPassword')} className={input} placeholder='Current password' aria-label='Current password' autoComplete='current-password' required />
        <input type='password' value={fields.newPassword} onChange={set('newPassword')} className={input} placeholder='New password (at least 6 characters)' aria-label='New password' autoComplete='new-password' minLength={6} required />
        <input type='password' value={fields.confirm} onChange={set('confirm')} className={input} placeholder='Type the new password again' aria-label='Confirm new password' autoComplete='new-password' minLength={6} required />
        <button disabled={saving} className='self-start bg-black text-white px-5 py-2 cursor-pointer disabled:bg-gray-500'>
          {saving ? 'Saving…' : 'Change password'}
        </button>
        <Link to='/forgot-password' className='text-gray-500 underline self-start'>Forgot your current password?</Link>
      </form>
    </Section>
  )
}

function Profile() {
  const { token, profile, logout, wishlist } = useContext(ShopContext)

  const heading = (
    <div className='text-2xl mb-6'>
      <Title text1={'MY'} text2={'ACCOUNT'} />
    </div>
  )

  if (!token) {
    return (
      <div className='border-t pt-16'>
        {heading}
        <div className='py-20 text-center'>
          <p className='text-gray-500 mb-8'>Log in to see your account.</p>
          <Link to='/login' state={{ from: '/profile' }} className='bg-black text-white text-sm px-8 py-3'>LOG IN</Link>
        </div>
      </div>
    )
  }

  if (!profile) {
    return (
      <div className='border-t pt-16'>
        {heading}
        <p className='py-20 text-center text-gray-500'>Loading your account…</p>
      </div>
    )
  }

  return (
    <div className='border-t pt-16 pb-10'>
      {heading}
      <VerifyEmailNotice className='mb-6' />

      <div className='grid gap-6 lg:grid-cols-[1fr_18rem] items-start'>
        <div className='flex flex-col gap-6 min-w-0'>
          <AccountDetails />
          <AddressBook />
          <ChangePassword />
        </div>

        <nav className='border text-sm flex flex-col' aria-label='Account'>
          <Link to='/orders' className='px-5 py-3 border-b hover:bg-gray-50'>My orders</Link>
          <Link to='/wishlist' className='px-5 py-3 border-b hover:bg-gray-50'>
            Wishlist {wishlist.length > 0 && <span className='text-gray-500'>({wishlist.length})</span>}
          </Link>
          <button type='button' onClick={logout} className='px-5 py-3 text-left hover:bg-gray-50 cursor-pointer'>Log out</button>
        </nav>
      </div>
    </div>
  )
}

export default Profile
