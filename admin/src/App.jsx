import React, { Suspense, lazy, useEffect, useState } from 'react'
import Sidebar from './components/Sidebar'
import {Routes,Route,Navigate}  from 'react-router-dom'
import Login from './components/Login'
import { ToastContainer } from 'react-toastify';
import axios from 'axios'
import { AdminNotificationsProvider } from './context/AdminNotifications'

// Each page loads when it is first opened
const Add = lazy(() => import('./pages/Add'))
const List = lazy(() => import('./pages/List'))
const Orders = lazy(() => import('./pages/Orders'))
const Edit = lazy(() => import('./pages/Edit'))
const Coupons = lazy(() => import('./pages/Coupons'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Returns = lazy(() => import('./pages/Returns'))
const Reviews = lazy(() => import('./pages/Reviews'))
const Notifications = lazy(() => import('./pages/Notifications'))

export const backendUrl = import.meta.env.VITE_BACKEND_URL
export const currency = '₹'


const App = () => {
  const [token,setToken] = useState(localStorage.getItem('token')?localStorage.getItem('token'):'');

  useEffect(()=>{
    localStorage.setItem('token',token)
  },[token])

  // The backend flags auth failures (such as an expired login), so go back to the login screen
  useEffect(()=>{
    const interceptor = axios.interceptors.response.use((response)=>{
      if(response.data?.authFailed){
        setToken('')
      }
      return response
    })
    return ()=>axios.interceptors.response.eject(interceptor)
  },[])



  return (
    <div className='min-h-screen lg:flex'>
      <ToastContainer position='bottom-right' autoClose={3500} hideProgressBar newestOnTop />
      {token === "" ? <main className='flex-1'><Login setToken={setToken}/></main>:
      <AdminNotificationsProvider token={token}>
      <>
        <Sidebar token={token} setToken={setToken}/>
        <main className='flex-1 min-w-0 px-4 sm:px-6 lg:px-10 py-6 sm:py-8 lg:py-10'>
          <div className='max-w-6xl mx-auto'>
            <Suspense fallback={<div className='min-h-[60vh]' aria-busy='true' />}>
            <Routes>
              <Route path='/' element={<Dashboard token={token}/>} />
              <Route path='/add' element={<Add token={token}/>} />
              <Route path='/List' element={<List token={token} />} />
              <Route path='/Orders' element={<Orders token={token}/>} />
              <Route path='/notifications' element={<Notifications />} />
              <Route path='/edit/:id' element={<Edit token={token}/>} />
              <Route path='/coupons' element={<Coupons token={token}/>} />
              <Route path='/returns' element={<Returns token={token}/>} />
              <Route path='/reviews' element={<Reviews token={token}/>} />
              {/* Unknown addresses open the dashboard */}
              <Route path='*' element={<Navigate to='/' replace />} />
            </Routes>
            </Suspense>
          </div>
        </main>
      </>
      </AdminNotificationsProvider>
      }
    </div>
  )
}

export default App