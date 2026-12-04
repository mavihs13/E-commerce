import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { BrowserRouter } from 'react-router-dom'
import { ShopContextProvider } from './Context/ShopContext.jsx'
import axios from 'axios'

// When the API refuses a request with an error status (such as 429, too many requests),
// show its explanation instead of "Request failed with status code 429"
axios.interceptors.response.use(undefined, (error) => {
  const message = error.response?.data?.message
  if (message) error.message = message
  return Promise.reject(error)
})

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
  <ShopContextProvider>
    <App/>
  </ShopContextProvider>
  </BrowserRouter>,
)
