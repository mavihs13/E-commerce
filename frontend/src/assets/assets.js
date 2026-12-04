// Images bundled with the storefront. Product photos come from the API (Cloudinary).
import hero_800 from './hero-800.webp'
import hero_1600 from './hero-1600.webp'
import about_img from './about.webp'
import contact_img from './contact.webp'
import razorpay_logo from './razorpay_logo.png'
import stripe_logo from './stripe_logo.png'

export const assets = {
    hero_img: hero_1600,
    // For srcset: the browser picks the smallest that is sharp on the screen
    hero_srcset: `${hero_800} 800w, ${hero_1600} 1600w`,
    about_img,
    contact_img,
    razorpay_logo,
    stripe_logo,
}
