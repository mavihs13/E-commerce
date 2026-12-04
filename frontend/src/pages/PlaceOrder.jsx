import React, { useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import Title from "../Components/Title";
import CartTotal from "../Components/CartTotal";
import { assets } from "../assets/assets";
import { useContext } from "react";
import { ShopContext } from "../Context/ShopContext";

function PlaceOrder() {
  const {
    navigate,
    backendUrl,
    token,
    cartItems,
    setCartItems,
    getCartAmount,
    delivery_fee,
    products,
    currency,
  } = useContext(ShopContext);

  const [method, setMethod] = useState("cod");
  // Stops a double click from placing the order twice
  const [placing, setPlacing] = useState(false);
  const [formData, setFromData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    street: "",
    city: "",
    state: "",
    zipcode: "",
    country: "",
    phone: "",
  });
  const onChangeHandler = (event) => {
    const name = event.target.name;
    const value = event.target.value;

    setFromData((data) => ({ ...data, [name]: value }));
  };

  // Razorpay's checkout script is only loaded when someone pays with it
  const loadRazorpayScript = () =>
    new Promise((resolve) => {
      if (window.Razorpay) return resolve(true);
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });

  // Without a payment id and signature, the backend checks whether the order got paid and removes it if not
  const verifyRazorpay = async (payload) => {
    try {
      const { data } = await axios.post(
        backendUrl + "/api/order/verifyRazorpay",
        payload,
        { headers: { token } },
      );
      if (data.success) {
        setCartItems({});
        navigate("/orders");
      } else {
        toast.error(data.message);
      }
    } catch (error) {
      console.log(error);
      toast.error(error.message);
    }
  };

  const openRazorpay = ({ keyId, order, orderId }) => {
    const razorpay = new window.Razorpay({
      key: keyId,
      amount: order.amount,
      currency: order.currency,
      name: "Z-Collections",
      description: "Order payment",
      order_id: order.id,
      prefill: {
        name: `${formData.firstName} ${formData.lastName}`,
        email: formData.email,
        contact: formData.phone,
      },
      handler: (response) => verifyRazorpay({ orderId, ...response }),
      modal: {
        ondismiss: () => verifyRazorpay({ orderId }),
      },
    });
    razorpay.open();
  };

  const onSubmitHandler = async (event) => {
    event.preventDefault();
    if (placing) return;
    if (!token) {
      toast.error("Log in to place your order");
      navigate("/login");
      return;
    }
    setPlacing(true);
    try {
      let orderItems = [];

      for (const items in cartItems) {
        for (const item in cartItems[items]) {
          if (cartItems[items][item] > 0) {
            const itemInfo = structuredClone(
              products.find((product) => product._id === items),
            );
            if (itemInfo) {
              itemInfo.size = item;
              itemInfo.quantity = cartItems[items][item];
              orderItems.push(itemInfo);
            }
          }
        }
      }
      let orderData = {
        address: formData,
        items: orderItems,
        amount: getCartAmount() + delivery_fee,
      };

      switch (method) {
        //API CALLS FOR COD
        case "cod": {
          const response = await axios.post(
            backendUrl + "/api/order/place",
            orderData,
            {
              headers: {
                token,
              },
            },
          );

          if (response.data.success) {
            setCartItems({});
            navigate("/orders");
          } else {
            toast.error(response.data.message);
          }

          break;
        }
        case "stripe": {
          const totalAmount = getCartAmount() + delivery_fee;

          if (totalAmount < 50) {
            toast.error("Minimum online payment amount is ₹50");
            return;
          }
          const responseStripe = await axios.post(backendUrl + "/api/order/stripe", orderData, { headers: { token } });
          if (responseStripe.data.success) {
            const { session_url } = responseStripe.data;
            window.location.replace(session_url);
          } else {
            toast.error(responseStripe.data.message);
          }

          break;
        }

        case "razorpay": {
          if (!(await loadRazorpayScript())) {
            toast.error("Could not load Razorpay. Check your connection and try again.");
            return;
          }
          const responseRazorpay = await axios.post(
            backendUrl + "/api/order/razorpay",
            orderData,
            { headers: { token } },
          );
          if (responseRazorpay.data.success) {
            openRazorpay(responseRazorpay.data);
          } else {
            toast.error(responseRazorpay.data.message);
          }
          break;
        }

        default:
          break;
      }
    } catch (error) {
      console.log(error);
      toast.error(error.message);
    } finally {
      setPlacing(false);
    }
  };

  // What's being bought, for the summary next to the form
  const lines = Object.entries(cartItems).flatMap(([productId, sizes]) =>
    Object.entries(sizes)
      .filter(([, quantity]) => quantity > 0)
      .map(([size, quantity]) => ({ product: products.find((item) => item._id === productId), size, quantity }))
      .filter((line) => line.product),
  );

  if (lines.length === 0) {
    return (
      <div className="border-t py-24 text-center">
        <p className="text-xl mb-2">Your cart is empty</p>
        <p className="text-gray-500 mb-8">Add something to your cart before checking out.</p>
        <Link to="/collection" className="bg-black text-white text-sm px-8 py-3">CONTINUE SHOPPING</Link>
      </div>
    );
  }

  const field = (name, placeholder, props = {}) => (
    <input
      required
      onChange={onChangeHandler}
      name={name}
      value={formData[name]}
      className="border border-gray-300 rounded py-1.5 px-3.5 w-full"
      type="text"
      placeholder={placeholder}
      aria-label={placeholder}
      {...props}
    />
  );

  const paymentMethods = [
    ["stripe", <img className="h-5" src={assets.stripe_logo} alt="Stripe" />],
    ["razorpay", <img className="h-5" src={assets.razorpay_logo} alt="Razorpay" />],
    ["cod", <span className="text-gray-600 text-sm font-medium">CASH ON DELIVERY</span>],
  ];

  return (
    <form
      onSubmit={onSubmitHandler}
      className="flex flex-col sm:flex-row justify-between gap-8 pt-5 sm:pt-14 min-h-[80vh] border-t"
    >
      {/*-----------Left side: delivery address---------*/}
      <div className="flex flex-col gap-4 w-full sm:max-w-[480px]">
        <div className="text-xl sm:text-2xl my-3">
          <Title text1={"DELIVERY"} text2={"INFORMATION"} />
        </div>
        <div className="flex gap-3">
          {field("firstName", "First name", { autoComplete: "given-name" })}
          {field("lastName", "Last name", { autoComplete: "family-name" })}
        </div>
        {field("email", "Email address", { type: "email", autoComplete: "email" })}
        {field("street", "Street address", { autoComplete: "street-address" })}
        <div className="flex gap-3">
          {field("city", "City", { autoComplete: "address-level2" })}
          {field("state", "State", { autoComplete: "address-level1" })}
        </div>
        <div className="flex gap-3">
          {field("zipcode", "PIN / ZIP code", { inputMode: "numeric", autoComplete: "postal-code" })}
          {field("country", "Country", { autoComplete: "country-name" })}
        </div>
        {field("phone", "Phone", { type: "tel", autoComplete: "tel" })}
      </div>

      {/* ---------------Right side: summary and payment---------------- */}
      <div className="sm:mt-8 w-full sm:max-w-[450px]">
        <div className="flex flex-col gap-3 mb-8">
          {lines.map(({ product, size, quantity }) => (
            <div key={`${product._id}-${size}`} className="flex items-center gap-3 text-sm">
              <img src={product.image[0]} alt="" className="w-12 bg-gray-100" />
              <div className="flex-1">
                <p className="line-clamp-1">{product.name}</p>
                <p className="text-gray-500">Size {size} × {quantity}</p>
              </div>
              <p>{currency}{product.price * quantity}</p>
            </div>
          ))}
        </div>

        <CartTotal />

        <div className="mt-12">
          <Title text1={"PAYMENT"} text2={"METHOD"} />
          <div className="flex flex-col gap-3 lg:flex-row" role="radiogroup" aria-label="Payment method">
            {paymentMethods.map(([value, label]) => (
              <button
                type="button"
                key={value}
                role="radio"
                aria-checked={method === value}
                onClick={() => setMethod(value)}
                className={`flex items-center gap-3 border p-2 px-3 cursor-pointer ${method === value ? "border-black" : "border-gray-300"}`}
              >
                <span className={`min-w-3.5 h-3.5 border rounded-full ${method === value ? "bg-green-400" : ""}`}></span>
                <span className="mx-2 flex items-center">{label}</span>
              </button>
            ))}
          </div>
          <div className="w-full text-end mt-8">
            <button
              type="submit"
              disabled={placing}
              className="bg-black text-white px-16 py-3 text-sm cursor-pointer disabled:bg-gray-400 disabled:cursor-wait"
            >
              {placing ? "PLACING ORDER…" : "PLACE ORDER"}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}

export default PlaceOrder;
