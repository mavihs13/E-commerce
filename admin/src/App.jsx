import React, { useEffect, useState } from 'react'
import Navbar from './components/Navbar'
import Sidebar from './components/Sidebar'
import {Routes,Route,Navigate}  from 'react-router-dom'
import Add from './pages/Add'
import List from './pages/List'
import Orders from './pages/Orders'
import Edit from './pages/Edit'
import Login from './components/Login'
import { ToastContainer } from 'react-toastify';
import axios from 'axios'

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
    <div className='bg-gray-50 min-h-screen'>
      <ToastContainer/>
      {token === "" ? <main><Login setToken={setToken}/></main>:
      <>
        <Navbar setToken={setToken}/>
        <hr />
        <div className='flex w-full'>
          <Sidebar/>
          <main className='w-[70%] mx-auto ml-[max(5vw,25px)] my-8 text-gray-600 text-base '>
            <Routes>
              <Route path='/add' element={<Add token={token}/>} />
              <Route path='/List' element={<List token={token} />} />
              <Route path='/Orders' element={<Orders token={token}/>} />
              <Route path='/edit/:id' element={<Edit token={token}/>} />
              {/* The home address and unknown ones open the orders */}
              <Route path='*' element={<Navigate to='/orders' replace />} />
            </Routes>
          </main>
        </div>
      </>
      }
      
    
    </div>
  )
}

export default App