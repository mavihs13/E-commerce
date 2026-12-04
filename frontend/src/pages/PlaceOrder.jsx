import React, { useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import Title from "../Components/Title";
import CartTotal from "../Components/CartTotal";
import CouponField from "../Components/CouponField";
import { assets } from "../assets/assets";
import { useContext } from "react";
import { ShopContext } from "../Context/ShopContext";
import AddressFields from "../Components/AddressFields";
import EmptyState from "../Components/EmptyState";
import { formatMoney } from "../utils/product";
import VerifyEmailNotice from "../Components/VerifyEmailNotice";
import { EMPTY_ADDRESS, pickAddress, formatAddress } from "../utils/address";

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
    profile,
    setProfile,
    coupon,
    removeCoupon,
    getDiscount,
  } = useContext(ShopContext);

  // UPI is what most shoppers in India pay with, so it's picked to start with
  const [method, setMethod] = useState("razorpay");
  // Stops a double click from placing the order twice
  const [placing, setPlacing] = useState(false);
  // The new address typed into the form
  const [newAddress, setNewAddress] = useState(EMPTY_ADDRESS);
  // Id of the saved address picked, or "new". Until someone picks, the default
  // (first) saved address is used.
  const [picked, setPicked] = useState(null);
  const [saveAddress, setSaveAddress] = useState(true);

  const savedAddresses = profile?.addresses ?? [];
  const choice = picked ?? savedAddresses[0]?._id ?? "new";
  const chosenSaved = savedAddresses.find((address) => address._id === choice);
  const formData = chosenSaved ? pickAddress(chosenSaved) : newAddress;

  // Adds a new address to the address book once the order went through, if asked to
  const rememberAddress = async () => {
    if (chosenSaved || !saveAddress || !profile) return;
    try {
      const { data } = await axios.post(backendUrl + "/api/user/address/add", { address: newAddress }, { headers: { token } });
      if (data.success) setProfile((current) => current && { ...current, addresses: data.addresses });
    } catch (error) {
      console.log(error);
    }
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

  // After an order goes through: empty the cart, forget the code and keep a new address
  const orderDone = async () => {
    setCartItems({});
    removeCoupon();
    await rememberAddress();
  };

  // Without a payment id and signature, the backend checks whether the order got paid and removes it if not
  const verifyRazorpay = async (payload) => {
    try {
      const { data } = await axios.post(
        backendUrl + "/api/order/verifyRazorpay",
        payload,
        { headers: { token } },
      );
      if (data.success) {
        await orderDone();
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
      // Open on UPI, with cards, net banking and wallets listed under it
      config: {
        display: {
          blocks: {
            upi: { name: "Pay with UPI", instruments: [{ method: "upi" }] },
          },
          sequence: ["block.upi"],
          preferences: { show_default_blocks: true },
        },
      },
      theme: { color: "#1f1b17" },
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
      navigate("/login", { state: { from: "/placeorder" } });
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
      const discount = getDiscount();
      const total = getCartAmount() - discount + delivery_fee;
      let orderData = {
        address: formData,
        items: orderItems,
        amount: total,
        // A code is only sent while the cart meets its minimum; the server checks it again
        ...(discount > 0 ? { couponCode: coupon.code } : {}),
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
            await orderDone();
            navigate("/orders");
          } else {
            toast.error(response.data.message);
          }

          break;
        }
        case "stripe": {
          if (total < 50) {
            toast.error("Minimum online payment amount is ₹50");
            return;
          }
          const responseStripe = await axios.post(backendUrl + "/api/order/stripe", orderData, { headers: { token } });
          if (responseStripe.data.success) {
            const { session_url } = responseStripe.data;
            removeCoupon();
            await rememberAddress();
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
      <div className="pt-10">
        <Title as="h1" size="page" title="Checkout" />
        <EmptyState title="Your cart is empty" text="Add something to your cart before checking out.">
          <Link to="/collection" className="btn btn-primary">Continue shopping</Link>
        </EmptyState>
      </div>
    );
  }

  const paymentMethods = [
    ["razorpay", "UPI", "Google Pay, PhonePe, Paytm or any UPI app. Cards, net banking and wallets work here too.", <img className="h-5" src={assets.razorpay_logo} alt="Razorpay" />, "Recommended"],
    ["stripe", "Credit or debit card", "Visa, Mastercard and American Express", <img className="h-5" src={assets.stripe_logo} alt="Stripe" />],
    ["cod", "Cash on delivery", "Pay in cash when your order arrives", null],
  ];

  // A round marker for the selected option in a list of choices
  const radioDot = (on) => (
    <span className={`mt-0.5 w-4.5 h-4.5 shrink-0 rounded-full border-2 flex items-center justify-center ${on ? "border-ink" : "border-gray-300"}`}>
      {on && <span className="w-2 h-2 rounded-full bg-ink" />}
    </span>
  );
  const choiceClass = (on) =>
    `flex items-start gap-3 rounded-xl border px-4 py-3.5 text-left text-sm cursor-pointer transition-colors ${on ? "border-ink bg-white ring-1 ring-ink" : "border-gray-300 bg-white hover:border-gray-500"}`;

  return (
    <form onSubmit={onSubmitHandler} className="pt-10">
      <Title as="h1" size="page" title="Checkout" />

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_26rem] items-start">
        <div className="flex flex-col gap-6 min-w-0">
          {/*-----------Delivery address---------*/}
          <section className="card p-5 sm:p-7">
            <h2 className="flex items-center gap-3 font-display text-xl mb-5">
              <span className="w-7 h-7 rounded-full bg-ink text-paper text-xs font-sans font-semibold flex items-center justify-center">1</span>
              Delivery address
            </h2>
            {savedAddresses.length > 0 && (
              <div className="flex flex-col gap-2.5 mb-5" role="radiogroup" aria-label="Delivery address">
                {savedAddresses.map((address) => (
                  <button
                    type="button"
                    key={address._id}
                    role="radio"
                    aria-checked={choice === address._id}
                    onClick={() => setPicked(address._id)}
                    className={choiceClass(choice === address._id)}
                  >
                    {radioDot(choice === address._id)}
                    <span>
                      <span className="font-semibold">{address.firstName} {address.lastName}</span>
                      <span className="block text-gray-600 mt-0.5">{formatAddress(address)}</span>
                      <span className="block text-muted">{address.phone}</span>
                    </span>
                  </button>
                ))}
                <button
                  type="button"
                  role="radio"
                  aria-checked={choice === "new"}
                  onClick={() => setPicked("new")}
                  className={choiceClass(choice === "new")}
                >
                  {radioDot(choice === "new")}
                  Use a new address
                </button>
              </div>
            )}

            {choice === "new" && (
              <>
                <AddressFields value={newAddress} onChange={(name, value) => setNewAddress((data) => ({ ...data, [name]: value }))} />
                {profile && (
                  <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer mt-4">
                    <input type="checkbox" className="w-4 h-4 accent-ink" checked={saveAddress} onChange={(e) => setSaveAddress(e.target.checked)} />
                    Save this address for next time
                  </label>
                )}
              </>
            )}
          </section>

          {/*-----------Payment---------*/}
          <section className="card p-5 sm:p-7">
            <h2 className="flex items-center gap-3 font-display text-xl mb-5">
              <span className="w-7 h-7 rounded-full bg-ink text-paper text-xs font-sans font-semibold flex items-center justify-center">2</span>
              Payment
            </h2>
            <div className="flex flex-col gap-2.5" role="radiogroup" aria-label="Payment method">
              {paymentMethods.map(([value, title, hint, logo, badge]) => (
                <button
                  type="button"
                  key={value}
                  role="radio"
                  aria-checked={method === value}
                  onClick={() => setMethod(value)}
                  className={choiceClass(method === value)}
                >
                  {radioDot(method === value)}
                  <span className="flex-1">
                    <span className="flex flex-wrap items-center gap-2 font-semibold">
                      {title}
                      {badge && <span className="rounded-full bg-accent-soft text-accent px-2 py-0.5 text-[11px] font-semibold">{badge}</span>}
                    </span>
                    <span className="block text-muted mt-0.5">{hint}</span>
                  </span>
                  {logo && <span className="hidden sm:flex items-center">{logo}</span>}
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* ---------------Order summary---------------- */}
        <aside className="card p-5 sm:p-7 lg:sticky lg:top-24">
          <h2 className="font-display text-xl mb-5">Order summary</h2>
          <ul className="flex flex-col gap-4 mb-6">
            {lines.map(({ product, size, quantity }) => (
              <li key={`${product._id}-${size}`} className="flex items-center gap-3 text-sm">
                <span className="relative shrink-0">
                  <img src={product.image[0]} alt="" className="w-14 aspect-4/5 object-cover rounded-lg bg-gray-100" />
                  <span className="absolute -top-2 -right-2 min-w-5 h-5 px-1 rounded-full bg-gray-600 text-white text-[11px] leading-5 text-center">{quantity}</span>
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block line-clamp-1">{product.name}</span>
                  <span className="block text-muted">Size {size} × {quantity}</span>
                </span>
                <span className="font-medium">{currency}{formatMoney(product.price * quantity)}</span>
              </li>
            ))}
          </ul>

          <div className="mb-6"><CouponField /></div>
          <CartTotal />

          <VerifyEmailNotice className="mt-6" />
          <button
            type="submit"
            disabled={placing || profile?.emailVerified === false}
            className="btn btn-primary w-full mt-6 py-3.5"
          >
            {placing ? "Placing order…" : method === "cod" ? "Place order" : method === "razorpay" ? "Place order and pay by UPI" : "Place order and pay"}
          </button>
          <p className="mt-3 text-xs text-muted text-center">
            {method === "cod" ? "You pay when the order arrives." : "You'll finish paying in a secure window."}
          </p>
        </aside>
      </div>
    </form>
  );
}

export default PlaceOrder;
