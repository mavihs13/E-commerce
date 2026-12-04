import React, { useContext, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ShopContext } from '../Context/ShopContext';
import axios from 'axios';
import { toast } from 'react-toastify';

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
    <form onSubmit={onSubmitHandler} className='flex flex-col items-center w-[90%] sm:max-w-96 m-auto mt-14 gap-4 text-gray-800'>
      <div className='inline-flex items-center gap-2 mb-2 mt-10'>
        <h1 className='prata-regular text-3xl'>{currentState}</h1>
        <hr className='border-none h-[1.5px] w-8 bg-gray-800' />
      </div>
      {signingUp && (
        <input onChange={(e)=>setName(e.target.value)} value={name} type="text" className='w-full px-3 py-2 border border-gray-800' placeholder='Name' aria-label='Name' autoComplete='name' required />
      )}

      <input onChange={(e)=>setEmail(e.target.value)} value={email} type="email" className='w-full px-3 py-2 border border-gray-800' placeholder='Email' aria-label='Email' autoComplete='email' required />

      <input
        onChange={(e)=>setPassword(e.target.value)}
        value={password}
        type="password"
        className='w-full px-3 py-2 border border-gray-800'
        placeholder={signingUp ? 'Password (at least 6 characters)' : 'Password'}
        aria-label='Password'
        autoComplete={signingUp ? 'new-password' : 'current-password'}
        minLength={signingUp ? 6 : undefined}
        required
      />
      <div className='w-full flex justify-between text-sm mt-[-8px]'>
        <Link to='/forgot-password' state={{ email }} className='hover:underline'>Forgot your password?</Link>
        <button type='button' onClick={()=>setCurrentState(signingUp ? 'Login' : 'Sign Up')} className='cursor-pointer hover:underline'>
          {signingUp ? 'Login here' : 'Create account'}
        </button>
      </div>
      <button disabled={submitting} className='bg-black text-white font-light px-8 py-2 mt-4 cursor-pointer disabled:bg-gray-500'>
        {submitting ? 'Please wait…' : signingUp ? 'Sign Up' : 'Sign In'}
      </button>
    </form>
  )
}

export default Login
