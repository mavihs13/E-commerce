import React from 'react'
import { Link } from 'react-router-dom'
import { assets } from '../assets/assets'
import { CONTACT } from '../utils/store'

function Contact() {
  return (
    <div className='pt-10'>
      <div className='max-w-2xl'>
        <p className='eyebrow mb-2'>Contact</p>
        <h1 className='font-display text-4xl sm:text-5xl leading-tight'>We're happy to help.</h1>
        <p className='mt-4 text-muted leading-relaxed'>
          Questions about sizes, an order or a return? Write or call and we'll get back to you within one working day.
          For a cancellation or return, the quickest way is the <Link to='/orders' className='link text-ink'>orders page</Link>.
        </p>
      </div>

      <div className='mt-10 grid gap-6 md:grid-cols-[1fr_1.1fr] items-stretch'>
        <div className='card p-7 sm:p-9 flex flex-col gap-8'>
          <div>
            <p className='label uppercase tracking-[0.14em]'>Email</p>
            <a href={`mailto:${CONTACT.email}`} className='font-display text-2xl hover:text-accent break-all'>{CONTACT.email}</a>
          </div>
          <div>
            <p className='label uppercase tracking-[0.14em]'>Phone</p>
            <a href={`tel:${CONTACT.phoneHref}`} className='font-display text-2xl hover:text-accent'>{CONTACT.phone}</a>
            <p className='text-sm text-muted mt-1'>{CONTACT.hours}</p>
          </div>
          <div>
            <p className='label uppercase tracking-[0.14em]'>Store</p>
            <address className='not-italic mt-1 text-gray-600 leading-relaxed'>
              {CONTACT.address.map((line) => <span key={line} className='block'>{line}</span>)}
            </address>
          </div>
          <div className='mt-auto pt-6 border-t border-line'>
            <p className='font-semibold'>Work with us</p>
            <p className='text-sm text-muted mt-1'>We're always glad to hear from people who love clothes and helping customers.</p>
            <a href={`mailto:${CONTACT.email}?subject=Careers`} className='btn btn-outline btn-sm mt-4'>Send us your CV</a>
          </div>
        </div>
        <div className='overflow-hidden rounded-2xl bg-sand min-h-72'>
          <img src={assets.contact_img} width={897} height={897} loading='lazy' className='w-full h-full object-cover' alt='Our store counter' />
        </div>
      </div>
    </div>
  )
}

export default Contact
