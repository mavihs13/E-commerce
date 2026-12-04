import React from 'react'
import { Link } from 'react-router-dom'
import { assets } from '../assets/assets'
import OurPolicy from '../Components/OurPolicy'

const VALUES = [
  ['Checked by hand', 'Every piece is looked over before it ships, so what arrives matches what you saw.'],
  ['Simple to shop', 'Clear sizes, real stock levels and a checkout that takes a minute.'],
  ['Here to help', 'Questions about a size, an order or a return reach a real person.'],
]

function About() {
  return (
    <div className='pt-10'>
      <section className='grid gap-10 md:grid-cols-2 items-center'>
        <div className='overflow-hidden rounded-3xl bg-sand'>
          <img src={assets.about_img} width={1029} height={1046} className='w-full aspect-4/5 md:aspect-auto object-cover' alt='Folded clothes and accessories' />
        </div>
        <div className='flex flex-col gap-5 text-gray-600 leading-relaxed'>
          <p className='eyebrow'>About us</p>
          <h1 className='font-display text-4xl sm:text-5xl text-ink leading-tight'>Clothes you reach for every day.</h1>
          <p>
            Z-Collections started with a simple idea: everyday clothing should feel good, last long and not cost a fortune.
            We choose comfortable fabrics and easy shapes for women, men and kids, then keep the range small enough to know every piece well.
          </p>
          <p>
            We'd rather you buy one shirt you wear for years than five you forget about. That's why every order can be returned within 7 days,
            and why we tell you honestly when a size is about to run out.
          </p>
          <div className='flex gap-3 mt-2'>
            <Link to='/collection' className='btn btn-primary'>Shop the collection</Link>
            <Link to='/contact' className='btn btn-outline'>Get in touch</Link>
          </div>
        </div>
      </section>

      <section className='mt-24'>
        <h2 className='font-display text-2xl sm:text-3xl mb-8'>What we care about</h2>
        <div className='grid gap-4 md:grid-cols-3'>
          {VALUES.map(([title, text], index) => (
            <div key={title} className='card p-7'>
              <p className='font-display text-3xl text-accent'>0{index + 1}</p>
              <p className='font-semibold mt-4'>{title}</p>
              <p className='text-sm text-muted mt-2 leading-relaxed'>{text}</p>
            </div>
          ))}
        </div>
      </section>

      <OurPolicy />
    </div>
  )
}

export default About
