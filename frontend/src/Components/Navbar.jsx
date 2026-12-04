import {useState} from 'react'
import { assets } from '../assets/assets'
import { Link, NavLink } from 'react-router-dom'
import { useContext } from 'react'
import { ShopContext } from '../Context/ShopContext'
import HeartIcon from './HeartIcon'


function Navbar() {
  const [visible, setVisible] = useState(false);


  const {setShowSearch, getCartCount, navigate, token, logout, wishlist} = useContext(ShopContext)

  return (
    <div className='flex items-center justify-between py-5 font-medium'>

      <Link to='/'><img src={assets.logo} className='w-36' alt="" /></Link>

      <ul className='hidden sm:flex gap-5 text-sm text-gray-700'>
        <NavLink to='/' className='flex flex-col items-center gap-1'>
           <p>HOME</p>
           <hr className='w-2/4 border-none h-[1.5px] bg-gray-700 hidden' />
        </NavLink>

        <NavLink to='/collection' className='flex flex-col items-center gap-1'>
           <p>COLLECTIONS</p>
           <hr className='w-2/4 border-none h-[1.5px] bg-gray-700 hidden' />
        </NavLink>

        <NavLink to='/about' className='flex flex-col items-center gap-1'>
           <p>ABOUT</p>
           <hr className='w-2/4 border-none h-[1.5px] bg-gray-700 hidden' />
        </NavLink>
        <NavLink to='/contact' className='flex flex-col items-center gap-1'>
           <p>CONTACT</p>
           <hr className='w-2/4 border-none h-[1.5px] bg-gray-700 hidden' />
        </NavLink>

      </ul>

      <div className='flex items-center gap-6'>
        <img onClick={() => setShowSearch(true)} src={assets.search_icon} alt="" className='w-5 cursor-pointer' />
        <div className='group relative'>
           <button type='button' onClick={()=>navigate(token ? '/profile' : '/login')} className='block cursor-pointer' aria-label={token ? 'My account' : 'Log in'}>
             <img src={assets.profile_icon} className='w-5' alt="" />
           </button>

          {/* Account menu, on hover */}
          {token &&
           <div className='group-hover:block hidden absolute dropdown-menu right-0 pt-4 z-10'>
              <div className='flex flex-col gap-2 w-36 py-3 px-5 bg-slate-100 text-gray-500 rounded'>
                <Link to='/profile' className='hover:text-black'>My Account</Link>
                <Link to='/orders' className='hover:text-black'>Orders</Link>
                <Link to='/wishlist' className='hover:text-black'>Wishlist</Link>
                <button type='button' onClick={logout} className='text-left cursor-pointer hover:text-black'>Logout</button>
              </div>
           </div>
          }
        </div>
        <Link to='/wishlist' className='relative text-gray-700' aria-label='Wishlist'>
          <HeartIcon className='w-5 h-5' />
          {wishlist.length > 0 && (
            <p className='absolute right-[-5px] bottom-[-5px] w-4 text-center leading-4 bg-black text-white aspect-square rounded-full text-[8px]'>{wishlist.length}</p>
          )}
        </Link>
        <Link to='/cart' className='relative'>
        <img src={assets.cart_icon} className='w-5 min-w-5' alt="" />
        <p className=' absolute right-[-5px] bottom-[-5px] w-4 text-center leading-4 bg-black text-white aspect-square rounded-full text-[8px]'>{getCartCount()}</p>

        </Link>
        <img onClick={() => setVisible(!visible)} src={assets.menu_icon} className='w-5 cursor-pointer sm:hidden' alt="" />
      </div>
      {/* sidebar menu for smaller screens */}
      <div className={`absolute top-0 bottom-0 overflow-hidden bg-white transition-all ${visible ? 'w-1/2' : 'w-0'}`}>

        <div className='flex flex-col text-gray-600'>
          <div onClick={()=>setVisible(false)} className='flex items-center gap-4 p-3 cursor-pointer'>
            <img className='h-4 rotate-180' src={assets.dropdown_icon}  alt="" />
            <p>Back</p>

          </div>
          <NavLink onClick={()=>setVisible(false)} className='py-2 pl-6 border' to='/'>HOME</NavLink>
          <NavLink onClick={()=>setVisible(false)} className='py-2 pl-6 border' to='/collection'>COLLECTIONS</NavLink>
          <NavLink onClick={()=>setVisible(false)} className='py-2 pl-6 border' to='/about'>ABOUT</NavLink>
          <NavLink onClick={()=>setVisible(false)} className='py-2 pl-6 border' to='/contact'>CONTACT</NavLink>
          <NavLink onClick={()=>setVisible(false)} className='py-2 pl-6 border' to={token ? '/profile' : '/login'}>{token ? 'MY ACCOUNT' : 'LOG IN'}</NavLink>

        </div>

      </div>
    </div>
  )
}

export default Navbar