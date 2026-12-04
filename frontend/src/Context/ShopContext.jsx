import React, {useCallback, useEffect, useState} from 'react'
import axios from 'axios'
import { toast } from 'react-toastify';
import { useNavigate } from 'react-router-dom';
import { couponDiscount } from '../utils/coupons';
import { LIVE_ORDER, useLiveUpdates } from '../utils/live';



const ShopContext = React.createContext()

const GUEST_CART = 'guestCart'
// The discount code applied in the cart, kept for this browser tab
const COUPON = 'coupon'

const readCoupon = ()=>{
    try {
        return JSON.parse(sessionStorage.getItem(COUPON))
    } catch {
        return null
    }
}

const readGuestCart = ()=>{
    try {
        const cart = JSON.parse(localStorage.getItem(GUEST_CART))
        return cart && typeof cart === 'object' ? cart : {}
    } catch {
        return {}
    }
}

const ShopContextProvider = (props)=>{
    const currency = '₹';
    const delivery_fee = 10;

    const backendUrl = import.meta.env.VITE_BACKEND_URL


    const [search , setSearch] = useState('')
    const [showSearch, setShowSearch] = useState(false)
    // Without a login the cart lives in the browser, so it survives a refresh and is
    // merged into the saved cart at login
    const [cartItems, setCartItems] = useState(()=> localStorage.getItem('token') ? {} : readGuestCart())

    const [products,setProducts] = useState([])
    // False until the first product list arrives, so pages can show placeholders
    const [productsLoaded,setProductsLoaded] = useState(false)

    const [token,setToken] = useState(()=> localStorage.getItem('token') || '')
    // Name, email, saved addresses and wishlist of the logged-in customer (null until loaded)
    const [profile,setProfile] = useState(null)
    const [notifications, setNotifications] = useState([])
    const [unreadCount, setUnreadCount] = useState(0)
    // The discount code applied to the cart: { code, description, type, value, minOrder, maxDiscount }
    const [coupon,setCoupon] = useState(readCoupon)


    const navigate = useNavigate();

    // How many of this product are left in this size (0 if unknown)
    const getStock = (itemId, size)=>{
        const product = products.find((item)=>item._id===itemId)
        return product?.sizes.find((entry)=>entry.size===size)?.stock ?? 0
    }

    const stockMessage = (stock)=> stock === 0 ? 'This size is sold out' : `Only ${stock} left in this size`

    // The server has the final word on stock; if it refuses a change, show why and reload the saved cart
    const syncCart = async (path, body)=>{
        try {
            const response = await axios.post(backendUrl + path, body, { headers: { token } })
            if(!response.data.success && !response.data.authFailed){
                toast.error(response.data.message)
                getUserCart(token)
            }
        } catch (error) {
            toast.error(error.message)
        }
    }

    const addToCart = async (itemId, size)=>{
        if(!size){
            toast.error('Select Product Size');
            return;
        }
        const stock = getStock(itemId, size)
        if((cartItems[itemId]?.[size] || 0) + 1 > stock){
            toast.error(stockMessage(stock))
            return;
        }
        let carData = structuredClone(cartItems);

        if(carData[itemId]){
            if(carData[itemId][size]){
                carData[itemId][size] +=1;
            }else{
                carData[itemId][size] = 1;
            }
        }else{
            carData[itemId]={};
            carData[itemId][size]=1;
        }
        setCartItems(carData);
        //console.log("Token:", token);
        //console.log("Cart Data:", carData);
        if(token){
            await syncCart('/api/cart/add', { itemId, size })
        }
    }

    const getCartCount = ()=>{
        let totalCount = 0;
        for(const items in cartItems){
            for(const item in cartItems[items]){
                try{
                    if(cartItems[items][item]>0){
                        totalCount+=cartItems[items][item];
                    }
                }catch(error){
                    toast.error(error.message)
                }
            }
        }
        return totalCount;
    }

    const updateQuantity = async(itemId,size,quantity)=>{
        const stock = getStock(itemId, size)
        if(quantity > stock){
            toast.error(stockMessage(stock))
            quantity = stock
        }
        let carData  = structuredClone(cartItems);
        carData[itemId][size]=quantity;
        setCartItems(carData);
        if(token){
            await syncCart('/api/cart/update', {itemId,size,quantity})
        }
        return quantity
    }

    const getCartAmount = ()=>{
        let totalAmount = 0;
        for(const items in cartItems){
            let itemInfo = products.find((product)=>product._id===items)
            // Products still loading, or removed from the store, aren't counted
            if(!itemInfo) continue;
            for(const item in cartItems[items]){
                if(cartItems[items][item]>0){
                    totalAmount += itemInfo.price * cartItems[items][item];
                }
            }
        }
        return totalAmount;
    }

    // The cart as the server wants it: product id, size and quantity
    const getOrderItems = ()=> Object.entries(cartItems).flatMap(([_id, sizes])=>
        Object.entries(sizes)
            .filter(([, quantity])=>quantity > 0)
            .map(([size, quantity])=>({ _id, size, quantity })))

    // Checks a code against the cart on the server. Answers { success, message }.
    const applyCoupon = async(code)=>{
        try {
            const { data } = await axios.post(backendUrl+'/api/coupon/apply',{ code, items: getOrderItems() },{headers:{token}})
            if(data.success){
                setCoupon(data.coupon)
                toast.success(data.message)
            }
            return data
        } catch (error) {
            return { success: false, message: error.message }
        }
    }

    const removeCoupon = ()=> setCoupon(null)

    // What the applied code takes off the cart right now; 0 if the cart is under its minimum
    const getDiscount = ()=> couponDiscount(coupon, getCartAmount())

    // Changes some fields of a product in the list, e.g. its rating after a review
    const updateProduct = (productId, changes)=>{
        setProducts((list)=>list.map((item)=>item._id === productId ? { ...item, ...changes } : item))
    }

    const getProductsData = async () => {
    try {
       

        const response = await axios.get(backendUrl + "/api/product/list");

        

        if (response.data.success) {
            setProducts(response.data.products);
        } else {
            toast.error(response.data.message);
        }
    } catch (error) {
        console.log(error);
        toast.error(error.message);
    } finally {
        setProductsLoaded(true);
    }
};
    const getUserCart = async(token)=>{
        try {
            const response = await axios.post(backendUrl+'/api/cart/get',{},{headers:{token}})
            if(response.data.success){
                setCartItems(response.data.cartData)
            }
        } catch (error) {
            console.log(error);
            toast.error(error.message);
        }
    }

    const loadProfile = async(token)=>{
        try {
            const response = await axios.post(backendUrl+'/api/user/profile',{},{headers:{token}})
            if(response.data.success){
                setProfile(response.data.profile)
            }
        } catch (error) {
            console.log(error);
        }
    }

    const loadNotifications = useCallback(async (page = 1, unreadOnly = false, limit = 20) => {
        if (!token) return
        try {
            const { data } = await axios.post(backendUrl + '/api/notification/list', { page, limit, unreadOnly }, { headers: { token } })
            if (data.success) {
                setNotifications(data.notifications)
                setUnreadCount(data.unreadCount)
                return data
            }
            if (!data.authFailed) toast.error(data.message)
        } catch (error) {
            toast.error(error.message)
        }
    }, [backendUrl, token])

    const markNotificationRead = useCallback(async (notificationId) => {
        try {
            const { data } = await axios.post(backendUrl + '/api/notification/read', { notificationId }, { headers: { token } })
            if (data.success) {
                setNotifications((current) => current.map((item) => item._id === notificationId ? data.notification : item))
                setUnreadCount((count) => Math.max(0, count - (notifications.find((item) => item._id === notificationId && !item.read) ? 1 : 0)))
            } else if (!data.authFailed) toast.error(data.message)
            return data.success
        } catch (error) {
            toast.error(error.message)
            return false
        }
    }, [backendUrl, notifications, token])

    const markAllNotificationsRead = useCallback(async () => {
        try {
            const { data } = await axios.post(backendUrl + '/api/notification/read-all', {}, { headers: { token } })
            if (data.success) {
                setNotifications((current) => current.map((item) => ({ ...item, read: true, readAt: new Date().toISOString() })))
                setUnreadCount(0)
            } else if (!data.authFailed) toast.error(data.message)
        } catch (error) {
            toast.error(error.message)
        }
    }, [backendUrl, token])

    const removeNotification = useCallback(async (notificationId) => {
        try {
            const { data } = await axios.post(backendUrl + '/api/notification/remove', { notificationId }, { headers: { token } })
            if (data.success) {
                const removed = notifications.find((item) => item._id === notificationId)
                setNotifications((current) => current.filter((item) => item._id !== notificationId))
                if (removed && !removed.read) setUnreadCount((count) => Math.max(0, count - 1))
            } else if (!data.authFailed) toast.error(data.message)
        } catch (error) {
            toast.error(error.message)
        }
    }, [backendUrl, notifications, token])

    // Call with the token from logging in, signing up or resetting a password.
    // Items added before logging in are added to the saved cart first.
    const login = async(newToken)=>{
        localStorage.setItem('token',newToken)
        const guestCart = readGuestCart()
        if(Object.keys(guestCart).length > 0){
            try {
                const response = await axios.post(backendUrl+'/api/cart/merge',{cartData:guestCart},{headers:{token:newToken}})
                if(response.data.success){
                    response.data.notes.forEach((note)=>toast.info(note))
                } else {
                    toast.error(response.data.message)
                }
            } catch (error) {
                console.log(error);
            }
        }
        localStorage.removeItem(GUEST_CART)
        // Setting the token loads the saved cart and profile (see the effect below)
        setToken(newToken)
    }

    // Logged-out state: no token, empty cart, no profile
    const clearSession = ()=>{
        localStorage.removeItem('token')
        setToken('')
        setCartItems({})
        setProfile(null)
        setNotifications([])
        setUnreadCount(0)
        setCoupon(null)
    }

    const logout = ()=>{
        clearSession()
        navigate('/login')
    }

    const wishlist = profile?.wishlist ?? []

    const toggleWishlist = async(productId)=>{
        if(!token){
            toast.info('Log in to save items to your wishlist')
            navigate('/login')
            return
        }
        const saved = wishlist.includes(productId)
        // Show the change at once; put it back if the server refuses
        setProfile((current)=>current && {
            ...current,
            wishlist: saved ? current.wishlist.filter((id)=>id!==productId) : [...current.wishlist, productId],
        })
        try {
            const response = await axios.post(backendUrl+`/api/user/wishlist/${saved ? 'remove' : 'add'}`,{productId},{headers:{token}})
            if(response.data.success){
                setProfile((current)=>current && {...current, wishlist: response.data.wishlist})
            }else if(!response.data.authFailed){
                toast.error(response.data.message)
                loadProfile(token)
            }
        } catch (error) {
            toast.error(error.message)
            loadProfile(token)
        }
    }

    useEffect(()=>{
        getProductsData();
    },[])

    // The backend flags auth failures (such as an expired login), so drop the stale session
    useEffect(()=>{
        const interceptor = axios.interceptors.response.use((response)=>{
            if(response.data?.authFailed){
                clearSession()
            }
            return response
        })
        return ()=>axios.interceptors.response.eject(interceptor)
    },[])

    // Load the saved cart and profile whenever someone logs in (or opens the store logged in)
    useEffect(()=>{
        if(token){
            getUserCart(token)
            loadProfile(token)
        }
    },[token])

    // The latest notifications for the bell, and the unread count
    const refreshNotifications = useCallback(async () => {
        if (!token) return
        try {
            const [list, unread] = await Promise.all([
                axios.post(backendUrl + '/api/notification/list', { page: 1, limit: 8 }, { headers: { token } }),
                axios.post(backendUrl + '/api/notification/unread', {}, { headers: { token } }),
            ])
            if (list.data.success) setNotifications(list.data.notifications)
            if (unread.data.success) setUnreadCount(unread.data.count)
        } catch (error) {
            console.log(error)
        }
    }, [backendUrl, token])

    // Live updates: news arrives as it happens, and the orders page refetches when an order changes
    const live = useLiveUpdates(backendUrl, token, {
        order: (update) => window.dispatchEvent(new CustomEvent(LIVE_ORDER, { detail: update })),
        notification: (item) => {
            refreshNotifications()
            toast.info(item.title, { onClick: () => navigate(item.link || '/notifications') })
        },
        'notifications:changed': () => refreshNotifications(),
    })

    // Catch up on login and whenever live updates connect or drop. Without them, check every minute.
    useEffect(() => {
        if (!token) return undefined
        refreshNotifications()
        const interval = live ? null : window.setInterval(refreshNotifications, 60_000)
        const onFocus = () => { if (document.visibilityState === 'visible') refreshNotifications() }
        window.addEventListener('focus', onFocus)
        document.addEventListener('visibilitychange', onFocus)
        return () => {
            if (interval) window.clearInterval(interval)
            window.removeEventListener('focus', onFocus)
            document.removeEventListener('visibilitychange', onFocus)
        }
    }, [token, live, refreshNotifications])

    useEffect(()=>{
        if(coupon){
            sessionStorage.setItem(COUPON, JSON.stringify(coupon))
        } else {
            sessionStorage.removeItem(COUPON)
        }
    },[coupon])

    // Keep a logged-out shopper's cart in the browser
    useEffect(()=>{
        if(!token){
            localStorage.setItem(GUEST_CART, JSON.stringify(cartItems))
        }
    },[token, cartItems])


    const value= {
        products,
        productsLoaded,
        currency,
        delivery_fee,
        search,
        setSearch,
        showSearch,
        setShowSearch,
        cartItems,addToCart,
        setCartItems,
        getCartCount,updateQuantity,getStock,
        getCartAmount,
        navigate,
        backendUrl,
        token,login,logout,
        profile,setProfile,loadProfile,
        wishlist,toggleWishlist,
        notifications,unreadCount,loadNotifications,markNotificationRead,markAllNotificationsRead,removeNotification,
        getOrderItems,updateProduct,
        coupon,applyCoupon,removeCoupon,getDiscount,
    }
    return (
        <ShopContext.Provider value={value}>
            {props.children}
        </ShopContext.Provider>
    )
}

export {ShopContext,ShopContextProvider}

