import React, { useContext, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ShopContext } from '../Context/ShopContext'
import RelatedProduct from '../Components/RelatedProduct'
import { isSoldOut } from '../utils/product'
import { RETURN_DAYS } from '../utils/store'
import HeartIcon from '../Components/HeartIcon'
import { ReturnIcon, ShieldIcon, TruckIcon } from '../Components/Icons'
import { Stars } from '../Components/Stars'
import SizeGuide from '../Components/SizeGuide'
import Reviews from '../Components/Reviews'
import BoughtTogether from '../Components/BoughtTogether'
import RecentlyViewed from '../Components/RecentlyViewed'
import { rememberViewed } from '../utils/recentlyViewed'
import { fitVerdict } from '../utils/sizeGuide'

// Shown with "Only N left" when this few or fewer remain
const LOW_STOCK = 5

const DETAILS = [
  ['material', 'Material'],
  ['color', 'Colour'],
  ['fit', 'Fit'],
  ['occasion', 'Occasion'],
  ['care', 'Care'],
]

function ProductView({ product }) {
  const { currency, addToCart, wishlist, toggleWishlist, updateProduct } = useContext(ShopContext)
  const saved = wishlist.includes(product._id)
  const [image, setImage] = useState(product.image[0])
  const [size, setSize] = useState('')
  // Review totals, once the reviews load: rating, count and how the size felt
  const [summary, setSummary] = useState(null)

  useEffect(() => {
    rememberViewed(product._id)
  }, [product._id])

  // Keep the product's rating in step with its reviews, e.g. after the shopper posts one
  const onSummary = (next) => {
    setSummary(next)
    if (next.average !== (product.ratingAvg ?? 0) || next.count !== (product.ratingCount ?? 0)) {
      updateProduct(product._id, { ratingAvg: next.average, ratingCount: next.count })
    }
  }

  const rating = summary?.average ?? product.ratingAvg ?? 0
  const reviewCount = summary?.count ?? product.ratingCount ?? 0
  const fit = fitVerdict(summary?.fit)

  const selectedStock = size ? product.sizes.find((item) => item.size === size)?.stock ?? 0 : 0
  const soldOut = isSoldOut(product)
  const details = DETAILS.filter(([key]) => product[key]).map(([key, label]) => [label, product[key]])

  return (
    <div className='pt-6'>
      <nav className='text-xs text-muted mb-6' aria-label='Breadcrumb'>
        <Link to='/' className='hover:text-ink'>Home</Link>
        <span className='mx-2'>/</span>
        <Link to={`/collection?category=${product.category}`} className='hover:text-ink'>{product.category}</Link>
        <span className='mx-2'>/</span>
        <Link to={`/collection?category=${product.category}&type=${product.subCategory}`} className='hover:text-ink'>{product.subCategory}</Link>
      </nav>

      <div className='grid gap-8 lg:gap-14 md:grid-cols-[1.15fr_1fr] items-start'>

        {/*------------Product images------------*/}
        <div className='flex flex-col-reverse gap-3 sm:flex-row'>
          {product.image.length > 1 && (
            <div className='flex sm:flex-col gap-2 sm:gap-3 overflow-x-auto no-scrollbar sm:w-22 shrink-0 p-1 -m-1'>
              {product.image.map((item, index) => (
                <button
                  type='button'
                  key={index}
                  onClick={() => setImage(item)}
                  className={`w-16 sm:w-full shrink-0 overflow-hidden rounded-lg cursor-pointer ring-offset-2 ring-offset-paper transition ${item === image ? 'ring-2 ring-ink' : 'opacity-70 hover:opacity-100'}`}
                  aria-label={`Show image ${index + 1}`}
                  aria-pressed={item === image}
                >
                  <img src={item} alt='' className='w-full aspect-4/5 object-cover bg-gray-100' />
                </button>
              ))}
            </div>
          )}
          <div className='flex-1 overflow-hidden rounded-2xl bg-gray-100'>
            <img className='w-full aspect-4/5 object-cover' src={image} alt={product.name} />
          </div>
        </div>

        {/*---------Product details---------*/}
        <div className='md:sticky md:top-24'>
          <p className='eyebrow'>{product.category} · {product.subCategory}</p>
          <h1 className='font-display text-3xl sm:text-4xl leading-tight mt-2'>{product.name}</h1>
          {reviewCount > 0 && (
            <a href='#reviews' className='inline-flex items-center gap-2 mt-3 text-sm group'>
              <Stars value={rating} className='w-4 h-4' />
              <span className='font-semibold'>{rating.toFixed(1)}</span>
              <span className='text-muted group-hover:text-ink underline underline-offset-4 decoration-gray-300'>
                {reviewCount} review{reviewCount === 1 ? '' : 's'}
              </span>
            </a>
          )}
          <p className='mt-4 text-2xl font-semibold'>{currency}{product.price}</p>
          <p className='text-xs text-muted mt-1'>Including all taxes</p>
          <p className='mt-6 text-gray-600 leading-relaxed whitespace-pre-line'>{product.description}</p>

          <div className='mt-8'>
            <div className='flex items-baseline justify-between gap-4'>
              <p className='text-sm font-semibold'>
                Select size{size && <span className='font-normal text-muted'> · {size}</span>}
              </p>
              <SizeGuide product={product} fit={summary?.fit} />
            </div>
            {fit && (
              <p className='text-sm mt-1'>
                <span className='text-muted'>Fit:</span> {fit.text}{' '}
                <span className='text-muted'>({fit.count} of {fit.total} reviewer{fit.total === 1 ? '' : 's'})</span>
              </p>
            )}
            <div className='flex flex-wrap gap-2 mt-3'>
              {product.sizes.map((item) => (
                <button
                  type='button'
                  key={item.size}
                  onClick={() => setSize(item.size)}
                  disabled={item.stock === 0}
                  aria-pressed={item.size === size}
                  title={item.stock === 0 ? 'Sold out' : undefined}
                  className={`min-w-14 h-11 px-4 rounded-full border text-sm font-medium transition-colors ${
                    item.stock === 0
                      ? 'bg-transparent border-gray-200 text-gray-400 line-through cursor-not-allowed'
                      : item.size === size
                        ? 'bg-ink border-ink text-paper cursor-pointer'
                        : 'bg-white border-gray-300 hover:border-ink cursor-pointer'
                  }`}
                >
                  {item.size}
                </button>
              ))}
            </div>
            <p className='text-sm min-h-5 mt-3'>
              {selectedStock > 0 && selectedStock <= LOW_STOCK && (
                <span className='text-accent font-medium'>Only {selectedStock} left in this size</span>
              )}
              {!soldOut && product.sizes.some((item) => item.stock === 0) && !size && (
                <span className='text-muted'>Crossed-out sizes are sold out</span>
              )}
            </p>
          </div>

          <div className='flex gap-3 mt-4'>
            <button
              onClick={() => addToCart(product._id, size)}
              disabled={soldOut}
              className='btn btn-primary flex-1 py-3.5'
            >
              {soldOut ? 'Sold out' : 'Add to cart'}
            </button>
            <button
              type='button'
              onClick={() => toggleWishlist(product._id)}
              aria-pressed={saved}
              className='btn btn-outline py-3.5'
            >
              <HeartIcon filled={saved} className={`w-4 h-4 ${saved ? 'text-accent' : ''}`} />
              {saved ? 'Saved' : 'Wishlist'}
            </button>
          </div>

          <ul className='mt-8 grid gap-3 text-sm'>
            <li className='flex items-center gap-3'><TruckIcon className='w-5 h-5 text-accent' /> Cash on delivery available</li>
            <li className='flex items-center gap-3'><ReturnIcon className='w-5 h-5 text-accent' /> Return within {RETURN_DAYS} days of delivery</li>
            <li className='flex items-center gap-3'><ShieldIcon className='w-5 h-5 text-accent' /> Pay securely by UPI, card or net banking</li>
          </ul>

          {details.length > 0 && (
            <details open className='mt-8 border-t border-line group'>
              <summary className='flex items-center justify-between py-4 text-sm font-semibold cursor-pointer list-none'>
                Product details
                <span className='text-lg text-muted group-open:rotate-45 transition-transform' aria-hidden='true'>+</span>
              </summary>
              <dl className='grid grid-cols-[max-content_1fr] gap-x-8 gap-y-2.5 pb-4 text-sm'>
                {details.map(([label, value]) => (
                  <React.Fragment key={label}>
                    <dt className='text-muted'>{label}</dt>
                    <dd className='whitespace-pre-line'>{value}</dd>
                  </React.Fragment>
                ))}
              </dl>
            </details>
          )}
        </div>
      </div>

      <BoughtTogether productId={product._id} />
      <Reviews productId={product._id} onSummary={onSummary} />
      <RelatedProduct productId={product._id} category={product.category} subCategory={product.subCategory} />
      <RecentlyViewed excludeId={product._id} />
    </div>
  )
}

function Product() {
  const { productId } = useParams()
  const { products, productsLoaded } = useContext(ShopContext)
  const product = products.find((item) => item._id === productId)

  if (product) return <ProductView key={product._id} product={product} />

  if (!productsLoaded) {
    return (
      <div className='pt-12 grid md:grid-cols-[1.15fr_1fr] gap-12 animate-pulse' aria-hidden='true'>
        <div className='rounded-2xl bg-gray-200 aspect-4/5'></div>
        <div className='flex flex-col gap-4'>
          <div className='h-8 rounded bg-gray-200 w-3/4'></div>
          <div className='h-7 rounded bg-gray-200 w-1/4'></div>
          <div className='h-24 rounded bg-gray-200 w-full'></div>
        </div>
      </div>
    )
  }

  return (
    <div className='py-24 text-center'>
      <h1 className='font-display text-3xl mb-3'>This product is no longer available</h1>
      <p className='text-muted mb-8'>It may have been removed from the store.</p>
      <Link to='/collection' className='btn btn-primary'>Browse the shop</Link>
    </div>
  )
}

export default Product
