import React, { useContext } from 'react'
import { Link } from 'react-router-dom'
import { ShopContext } from '../Context/ShopContext'
import { ArrowRightIcon } from './Icons'

const CATEGORIES = ['Women', 'Men', 'Kids']

// One large photo per category, each opening the shop with that category picked
function CategoryTiles() {
  const { products, productsLoaded } = useContext(ShopContext)

  return (
    <section className='mt-16 sm:mt-20'>
      <div className='flex items-end justify-between gap-4 mb-6'>
        <h2 className='font-display text-2xl sm:text-3xl'>Shop by category</h2>
      </div>
      <div className='grid grid-cols-3 gap-3 sm:gap-6'>
        {CATEGORIES.map((category) => {
          const inCategory = products.filter((product) => product.category === category)
          const cover = inCategory[0]?.image[0]
          return (
            <Link key={category} to={`/collection?category=${category}`} className='group relative block overflow-hidden rounded-2xl bg-gray-200 aspect-3/4'>
              {cover && <img src={cover} alt='' loading='lazy' className='absolute inset-0 w-full h-full object-cover transition duration-700 group-hover:scale-105' />}
              {!productsLoaded && <span className='absolute inset-0 animate-pulse bg-gray-200' />}
              <span className='absolute inset-0 bg-gradient-to-t from-ink/60 via-ink/0 to-transparent' />
              <span className='absolute inset-x-0 bottom-0 p-3 sm:p-6 flex items-end justify-between gap-2 text-white'>
                <span>
                  <span className='block font-display text-lg sm:text-3xl'>{category}</span>
                  {productsLoaded && <span className='hidden sm:block text-xs text-white/80 mt-1'>{inCategory.length} styles</span>}
                </span>
                <span className='hidden sm:flex w-10 h-10 rounded-full bg-white text-ink items-center justify-center transition group-hover:translate-x-1'>
                  <ArrowRightIcon className='w-4 h-4' />
                </span>
              </span>
            </Link>
          )
        })}
      </div>
    </section>
  )
}

export default CategoryTiles
