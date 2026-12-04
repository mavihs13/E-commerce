import React, { useContext, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ShopContext } from '../Context/ShopContext';
import axios from 'axios';
import { toast } from 'react-toastify';
import AuthCard, { AuthField } from '../Components/AuthCard'

function Login() {
  const [currentState , setCurrentState] = useState('Login');
  const [submitting, setSubmitting] = useState(false)

  const {token,login,navigate,backendUrl} = useContext(ShopContext)
  // Pages that send people here (such as checkout) pass where to go back to
  const location = useLocation()
  const returnTo = location.state?.from || '/'

  const [name,setName] = useState('')
  const [password,setPassword] = useState('')
  const [email,setEmail] = useState('')

  const signingUp = currentState === 'Sign Up'

  const onSubmitHandler = async(ev)=>{
    ev.preventDefault();
    if (submitting) return
    setSubmitting(true)
    try {
      const response = signingUp
        ? await axios.post(backendUrl + '/api/user/register',{name,email,password})
        : await axios.post(backendUrl + '/api/user/login',{email,password})

      if(response.data.success){
        if (signingUp) toast.success('Welcome! Check your inbox to confirm your email.')
        await login(response.data.token)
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
      eyebrow={signingUp ? 'Join us' : 'Welcome back'}
      title={signingUp ? 'Create your account' : 'Sign in'}
      subtitle={signingUp ? 'Save addresses, keep a wishlist and follow your orders.' : 'Sign in to see your orders and saved items.'}
    >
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
      <p className='mt-6 pt-6 border-t border-line text-sm text-center text-muted'>
        {signingUp ? 'Already have an account? ' : 'New to Z-Collections? '}
        <button type='button' onClick={()=>setCurrentState(signingUp ? 'Login' : 'Sign Up')} className='link text-ink font-semibold'>
          {signingUp ? 'Log in here' : 'Create account'}
        </button>
      </p>
    </AuthCard>
  )
}

export default Login
