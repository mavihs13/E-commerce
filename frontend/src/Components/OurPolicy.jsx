import React from 'react'
import { ChatIcon, ReturnIcon, ShieldIcon, TruckIcon } from './Icons'

const POINTS = [
  [TruckIcon, 'Delivered to your door', 'Track every step, from packing to your doorstep.'],
  [ReturnIcon, '7-day returns', 'Changed your mind? Ask for a return from your orders page.'],
  [ShieldIcon, 'Pay your way', 'Card, UPI and wallets, or cash when it arrives.'],
  [ChatIcon, 'Real people to help', 'Write or call us and we reply within a working day.'],
]

function OurPolicy() {
  return (
    <section className='mt-20 grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-4'>
      {POINTS.map(([Icon, title, text]) => (
        <div key={title} className='bg-paper p-6 flex flex-col gap-3'>
          <span className='w-10 h-10 rounded-full bg-accent-soft text-accent flex items-center justify-center'>
            <Icon className='w-5 h-5' />
          </span>
          <p className='font-semibold text-sm'>{title}</p>
          <p className='text-sm text-muted leading-relaxed'>{text}</p>
        </div>
      ))}
    </section>
  )
}

export default OurPolicy
