import React, { useContext, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ShopContext } from '../Context/ShopContext';
import axios from 'axios';
import { toast } from 'react-toastify';
import AuthCard, { AuthField } from '../Components/AuthCard'
import ResendVerificationForm from '../Components/ResendVerificationForm'

function Login() {
  const [currentState , setCurrentState] = useState('Login');
  const [submitting, setSubmitting] = useState(false)
  const [notice, setNotice] = useState('')

  const {token,login,navigate,backendUrl} = useContext(ShopContext)
  // Pages that send people here (such as checkout) pass where to go back to
  const location = useLocation()
  const returnTo = location.state?.from || '/'

  const [name,setName] = useState('')
  const [password,setPassword] = useState('')
  const [email,setEmail] = useState('')

  const signingUp = currentState === 'Sign Up'
  const resending = currentState === 'Resend Verification'

  const onSubmitHandler = async(ev)=>{
    ev.preventDefault();
    if (submitting) return
    setSubmitting(true)
    try {
      const response = signingUp
        ? await axios.post(backendUrl + '/api/user/register',{name,email,password})
        : await axios.post(backendUrl + '/api/user/login',{email,password})

      if(response.data.success){
        if (signingUp) {
          setNotice(response.data.message)
          setCurrentState('Login')
          return
        }
        await login(response.data.token)
      }else if(response.data.needsVerification){
        setCurrentState('Resend Verification')
        setNotice(response.data.message)
      }else{
        toast.error(response.data.message)
      }
    } catch (error) {
      toast.error(error.message)
    } finally {
      setSubmitting(false)
    }
  }

  useEffect(()=>{
    if(token){
      navigate(returnTo, { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[token])

  return (
    <AuthCard
      eyebrow={resending ? 'Email verification' : signingUp ? 'Join us' : 'Welcome back'}
      title={resending ? 'Resend verification' : signingUp ? 'Create your account' : 'Sign in'}
      subtitle={resending ? 'Enter your email and we’ll send a new link if your account needs verification.' : signingUp ? 'Save addresses, keep a wishlist and follow your orders.' : 'Sign in to see your orders and saved items.'}
    >
      {notice && <p className='mb-4 text-sm text-muted' role='status'>{notice}</p>}
      {resending ? (
        <ResendVerificationForm
          initialEmail={email}
          onBack={() => {
            setNotice('')
            setCurrentState('Login')
          }}
        />
      ) : (
        <form onSubmit={onSubmitHandler} className='flex flex-col gap-4'>
          {signingUp && (
            <AuthField label='Name' onChange={(e)=>setName(e.target.value)} value={name} type='text' autoComplete='name' />
          )}
          <AuthField label='Email' onChange={(e)=>setEmail(e.target.value)} value={email} type='email' autoComplete='email' />
          <AuthField
            label='Password'
            onChange={(e)=>setPassword(e.target.value)}
            value={password}
            type='password'
            placeholder={signingUp ? 'At least 6 characters' : undefined}
            autoComplete={signingUp ? 'new-password' : 'current-password'}
            minLength={signingUp ? 6 : undefined}
          />
          {!signingUp && (
            <Link to='/forgot-password' state={{ email }} className='self-end -mt-1 text-sm link'>Forgot your password?</Link>
          )}
          <button disabled={submitting} className='btn btn-primary w-full mt-2 py-3.5'>
            {submitting ? 'Please wait…' : signingUp ? 'Sign up' : 'Sign in'}
          </button>
        </form>
      )}
      {!resending && (
        <div className='mt-6 pt-6 border-t border-line text-sm text-center text-muted'>
          {!signingUp && (
            <p className='mb-3'>
              Need a verification link?{' '}
              <button type='button' onClick={()=>setCurrentState('Resend Verification')} className='link text-ink font-semibold'>
                Resend it
              </button>
            </p>
          )}
          <p>
            {signingUp ? 'Already have an account? ' : 'New to Z-Collections? '}
            <button type='button' onClick={()=>{ setNotice(''); setCurrentState(signingUp ? 'Login' : 'Sign Up') }} className='link text-ink font-semibold'>
              {signingUp ? 'Log in here' : 'Create account'}
            </button>
          </p>
        </div>
      )}
    </AuthCard>
  )
}

export default Login
