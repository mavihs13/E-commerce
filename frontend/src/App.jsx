import React, { useEffect } from 'react'
import { Routes, Route, useLocation } from 'react-router-dom'
import Home from './pages/Home'
import Collection from './pages/Collection'
import About from './pages/About'
import Contact from './pages/Contact'
import Cart from './pages/Cart'
import Login from './pages/Login'
import PlaceOrder from './pages/PlaceOrder'
import Orders from './pages/Orders'
import Product from './pages/Product'
import Navbar from './Components/Navbar'
import SearchBar from './Components/SearchBar'
import Footer from './Components/Footer'
import Verify from './pages/Verify'
import Profile from './pages/Profile'
import Wishlist from './pages/Wishlist'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import VerifyEmail from './pages/VerifyEmail'
import NotFound from './pages/NotFound'
import Notifications from './pages/Notifications'
import { ToastContainer } from 'react-toastify'
import AppStatus from './Components/AppStatus'
import Stylist from './Components/Stylist'

// Opening a new page starts at its top, as on a normal website
function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

function App() {
  return (
    <div className='min-h-screen flex flex-col'>
      <ScrollToTop />
      <ToastContainer position='bottom-right' autoClose={3500} hideProgressBar newestOnTop />
      <AppStatus />
      <Navbar />
      <SearchBar />

      <main className='page flex-1'>
        <Routes>
          <Route path='/' element={<Home />} />
          <Route path='/collection' element={<Collection />} />
          <Route path='/about' element={<About />} />
          <Route path='/contact' element={<Contact />} />
          <Route path='/cart' element={<Cart />} />
          <Route path='/login' element={<Login />} />
          <Route path='/placeorder' element={<PlaceOrder />} />
          <Route path='/orders' element={<Orders />} />
          <Route path='/product/:productId' element={<Product />} />
          <Route path='/Verify' element={<Verify />} />
          <Route path='/profile' element={<Profile />} />
          <Route path='/wishlist' element={<Wishlist />} />
          <Route path='/notifications' element={<Notifications />} />
          <Route path='/forgot-password' element={<ForgotPassword />} />
          {/* Links from emails */}
          <Route path='/reset-password/:token' element={<ResetPassword />} />
          <Route path='/verify-email/:token' element={<VerifyEmail />} />
          <Route path='*' element={<NotFound />} />
        </Routes>
      </main>

      <Footer />
      <Stylist />
    </div>
  )
}

export default App
