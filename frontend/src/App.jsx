import React, { Suspense, lazy, useEffect } from 'react'
import { Routes, Route, useLocation } from 'react-router-dom'
import Home from './pages/Home'
import Navbar from './Components/Navbar'
import SearchBar from './Components/SearchBar'
import Footer from './Components/Footer'
import { ToastContainer } from 'react-toastify'
import AppStatus from './Components/AppStatus'
import Stylist from './Components/Stylist'

// The home page comes with the app; the other pages load when they are first opened
const Collection = lazy(() => import('./pages/Collection'))
const About = lazy(() => import('./pages/About'))
const Contact = lazy(() => import('./pages/Contact'))
const Cart = lazy(() => import('./pages/Cart'))
const Login = lazy(() => import('./pages/Login'))
const PlaceOrder = lazy(() => import('./pages/PlaceOrder'))
const Orders = lazy(() => import('./pages/Orders'))
const Product = lazy(() => import('./pages/Product'))
const Verify = lazy(() => import('./pages/Verify'))
const Profile = lazy(() => import('./pages/Profile'))
const Wishlist = lazy(() => import('./pages/Wishlist'))
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'))
const ResetPassword = lazy(() => import('./pages/ResetPassword'))
const VerifyEmail = lazy(() => import('./pages/VerifyEmail'))
const NotFound = lazy(() => import('./pages/NotFound'))
const Notifications = lazy(() => import('./pages/Notifications'))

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
        {/* Keeps the page's height while the next page loads, so the footer doesn't jump up */}
        <Suspense fallback={<div className='min-h-[60vh]' aria-busy='true' />}>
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
        </Suspense>
      </main>

      <Footer />
      <Stylist />
    </div>
  )
}

export default App
