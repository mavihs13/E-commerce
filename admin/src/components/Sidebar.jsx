import React from 'react'
import { NavLink } from 'react-router-dom'
import { assets } from '../assets/assets'

const Sidebar = () => {
  return (
    <nav aria-label='Admin sections' className='w-[18%] min-h-screen border-r-2 '>
        <div className=' flex flex-col gap-4 pt-6 pl-[20%] text-[15px] '> 
            <NavLink className='flex items-center gap-3 border border-gray-300 border-r-0 px-3 py-2 rounded-l' to="/add">

            <img className='w-5 h-5' src={assets.add_icon} alt="" />
            <p className='sr-only md:not-sr-only'>Add Items</p>

            </NavLink>
            <NavLink className='flex items-center gap-3 border border-gray-300 border-r-0 px-3 py-2 rounded-l' to="/list">

            <img className='w-5 h-5' src={assets.order_icon} alt="" />
            <p className='sr-only md:not-sr-only'>List Items</p>

            </NavLink>
            <NavLink className='flex items-center gap-3 border border-gray-300 border-r-0 px-3 py-2 rounded-l' to="/orders">

            <img className='w-5 h-5' src={assets.order_icon} alt="" />
            <p className='sr-only md:not-sr-only'>Orders</p>

            </NavLink>
        </div>
    </nav>
  )
}

export default Sidebar