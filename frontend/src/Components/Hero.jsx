import React from 'react'
import { Link } from 'react-router-dom'
import { assets } from '../assets/assets'
import { ArrowRightIcon } from './Icons'

function Hero() {
  return (
    <section className='mt-6 sm:mt-8 grid md:grid-cols-2 overflow-hidden rounded-3xl bg-sand'>
      <div className='flex flex-col justify-center gap-6 px-6 py-12 sm:px-12 lg:px-16'>
        <p className='eyebrow'>New this season</p>
        <h1 className='font-display text-4xl sm:text-5xl lg:text-6xl leading-[1.05] text-ink'>
          Easy layers for <em className='text-accent not-italic sm:italic'>every</em> day.
        </h1>
        <p className='text-muted max-w-md leading-relaxed'>
          Soft cotton tops, relaxed trousers and warm knits for women, men and kids. Pay online or when it arrives, and return within 7 days.
        </p>
        <div className='flex flex-wrap gap-3'>
          <Link to='/collection?sort=newest' className='btn btn-primary'>
            Shop new arrivals <ArrowRightIcon className='w-4 h-4' />
          </Link>
          <a href='#best-sellers' className='btn btn-outline'>See best sellers</a>
        </div>
      </div>
      <div className='relative min-h-72 md:min-h-[32rem]'>
        <img
          src={assets.hero_img}
          srcSet={assets.hero_srcset}
          sizes='(min-width: 768px) 50vw, 100vw'
          width={1600}
          height={1200}
          fetchPriority='high'
          className='absolute inset-0 w-full h-full object-cover'
          alt='Knitwear and jackets on a clothes rail'
        />
      </div>
    </section>
  )
}

export default Hero
