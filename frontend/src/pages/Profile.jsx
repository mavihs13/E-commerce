import React, { useContext, useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'react-toastify'
import { ShopContext } from '../Context/ShopContext'
import Title from '../Components/Title'
import AddressFields from '../Components/AddressFields'
import VerifyEmailNotice from '../Components/VerifyEmailNotice'
import EmptyState from '../Components/EmptyState'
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
    <section className='card p-5 sm:p-7'>
      <h2 className='font-display text-xl mb-5'>{title}</h2>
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
          <span className='label'>Name</span>
          <div className='flex gap-2'>
            <input value={name} onChange={(e) => setName(e.target.value)} className='field flex-1 min-w-0' autoComplete='name' required maxLength={100} />
            <button disabled={saving || name.trim() === profile.name || !name.trim()} className='btn btn-outline btn-sm'>
              Save
            </button>
          </div>
        </label>
        <div className='flex flex-col gap-1'>
          <span className='label'>Email</span>
          <p className='flex flex-wrap items-center gap-2 py-1.5'>
            <span className='min-w-0 break-all'>{profile.email}</span>
            {profile.emailVerified
              ? <span className='text-xs font-medium text-green-800 bg-green-50 rounded-full px-2.5 py-0.5'>Confirmed</span>
              : <span className='text-xs font-medium text-amber-800 bg-amber-50 rounded-full px-2.5 py-0.5'>Not confirmed</span>}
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
        <p className='text-sm text-muted mb-4'>No saved addresses yet. Save one here, or tick "Save this address" at checkout.</p>
      )}

      <div className='flex flex-col gap-3'>
        {addresses.map((address, index) => (
          <div key={address._id} className='rounded-xl border border-line px-4 py-4 text-sm'>
            {editing === address._id ? (
              <form onSubmit={save} className='flex flex-col gap-4'>
                <AddressFields value={draft} onChange={(name, value) => setDraft((d) => ({ ...d, [name]: value }))} />
                <div className='flex gap-2'>
                  <button disabled={busy} className='btn btn-primary btn-sm'>Save</button>
                  <button type='button' onClick={() => setEditing(null)} className='btn btn-outline btn-sm'>Cancel</button>
                </div>
              </form>
            ) : (
              <div className='flex flex-col sm:flex-row sm:items-start justify-between gap-3'>
                <div>
                  <p className='font-medium flex items-center gap-2'>
                    {address.firstName} {address.lastName}
                    {index === 0 && <span className='text-[11px] font-semibold bg-accent-soft text-accent rounded-full px-2.5 py-0.5'>Default</span>}
                  </p>
                  <p className='text-gray-600'>{formatAddress(address)}</p>
                  <p className='text-muted'>{address.phone} · {address.email}</p>
                </div>
                <div className='flex gap-4 shrink-0'>
                  {index > 0 && (
                    <button type='button' disabled={busy} onClick={() => run('/api/user/address/default', { id: address._id })} className='link'>Make default</button>
                  )}
                  <button type='button' onClick={() => startEditing(address)} className='link'>Edit</button>
                  <button type='button' disabled={busy} onClick={() => remove(address)} className='link text-red-700'>Remove</button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {editing === 'new' ? (
        <form onSubmit={save} className='flex flex-col gap-4 mt-4 rounded-xl border border-line px-4 py-5 text-sm'>
          <p className='font-semibold'>New address</p>
          <AddressFields value={draft} onChange={(name, value) => setDraft((d) => ({ ...d, [name]: value }))} />
          <div className='flex gap-2'>
            <button disabled={busy} className='btn btn-primary btn-sm'>Save address</button>
            <button type='button' onClick={() => setEditing(null)} className='btn btn-outline btn-sm'>Cancel</button>
          </div>
        </form>
      ) : (
        addresses.length < 10 && (
          <button type='button' onClick={() => startEditing(null)} className='mt-4 btn btn-outline btn-sm'>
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

  const input = 'field'

  return (
    <Section title='Change password'>
      <form onSubmit={save} className='flex flex-col gap-3 text-sm sm:max-w-sm'>
        <input type='password' value={fields.currentPassword} onChange={set('currentPassword')} className={input} placeholder='Current password' aria-label='Current password' autoComplete='current-password' required />
        <input type='password' value={fields.newPassword} onChange={set('newPassword')} className={input} placeholder='New password (at least 6 characters)' aria-label='New password' autoComplete='new-password' minLength={6} required />
        <input type='password' value={fields.confirm} onChange={set('confirm')} className={input} placeholder='Type the new password again' aria-label='Confirm new password' autoComplete='new-password' minLength={6} required />
        <button disabled={saving} className='self-start btn btn-primary'>
          {saving ? 'Saving…' : 'Change password'}
        </button>
        <Link to='/forgot-password' className='text-muted link self-start text-sm'>Forgot your current password?</Link>
      </form>
    </Section>
  )
}

function Profile() {
  const { token, profile, logout, wishlist } = useContext(ShopContext)

  if (!token) {
    return (
      <div className='pt-10'>
        <Title as='h1' size='page' title='My account' />
        <EmptyState title='Welcome' text='Log in to see your account.'>
          <Link to='/login' state={{ from: '/profile' }} className='btn btn-primary'>Log in</Link>
        </EmptyState>
      </div>
    )
  }

  if (!profile) {
    return (
      <div className='pt-10'>
        <Title as='h1' size='page' title='My account' />
        <p className='py-20 text-center text-muted'>Loading your account…</p>
      </div>
    )
  }

  const navLink = 'flex items-center justify-between px-5 py-3.5 hover:bg-gray-50 transition-colors'

  return (
    <div className='pt-10'>
      <Title as='h1' size='page' eyebrow='My account' title={`Hello, ${profile.name.split(' ')[0]}`} />
      <VerifyEmailNotice className='mt-6' />

      <div className='mt-8 grid gap-6 lg:grid-cols-[16rem_1fr] items-start'>
        <nav className='card overflow-hidden text-sm flex flex-col divide-y divide-line lg:sticky lg:top-24' aria-label='Account'>
          <Link to='/orders' className={navLink}>My orders <span aria-hidden='true'>→</span></Link>
          <Link to='/notifications' className={navLink}>Notifications <span aria-hidden='true'>→</span></Link>
          <Link to='/wishlist' className={navLink}>
            <span>Wishlist {wishlist.length > 0 && <span className='text-muted'>({wishlist.length})</span>}</span>
            <span aria-hidden='true'>→</span>
          </Link>
          <button type='button' onClick={logout} className={`${navLink} text-left cursor-pointer text-muted`}>Log out</button>
        </nav>

        <div className='flex flex-col gap-6 min-w-0'>
          <AccountDetails />
          <AddressBook />
          <ChangePassword />
        </div>
      </div>
    </div>
  )
}

export default Profile
