import React, {useEffect, useState} from 'react'
import axios from 'axios'
import { toast } from 'react-toastify';
import { useNavigate } from 'react-router-dom';



const ShopContext = React.createContext()

const ShopContextProvider = (props)=>{
    const currency = '₹';
    const delivery_fee = 10;

    const backendUrl = import.meta.env.VITE_BACKEND_URL


    const [search , setSearch] = useState('')
    const [showSearch, setShowSearch] = useState(false)
    const [cartItems, setCartItems] = useState({})

    const [products,setProducts] = useState([])
    // False until the first product list arrives, so pages can show placeholders
    const [productsLoaded,setProductsLoaded] = useState(false)

    const [token,setToken] = useState('')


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

    


    useEffect(()=>{
        getProductsData();
    },[])

    // The backend flags auth failures (such as an expired login), so drop the stale token
    useEffect(()=>{
        const interceptor = axios.interceptors.response.use((response)=>{
            if(response.data?.authFailed){
                localStorage.removeItem('token')
                setToken('')
            }
            return response
        })
        return ()=>axios.interceptors.response.eject(interceptor)
    },[])

    useEffect(()=>{
        if(!token && localStorage.getItem('token')){
            setToken(localStorage.getItem('token'))
            getUserCart(localStorage.getItem('token'));

        }
    },[])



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
        setToken,token
    }
    return (
        <ShopContext.Provider value={value}>
            {props.children}
        </ShopContext.Provider>
    )
}

export {ShopContext,ShopContextProvider}

