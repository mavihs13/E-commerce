import React from 'react'
import { Link } from 'react-router-dom'
import { Wordmark } from './Navbar'
import { CONTACT } from '../utils/store'
import { useInstallPrompt } from '../utils/install'

const COLUMNS = [
  ['Shop', [['/collection?category=Women', 'Women'], ['/collection?category=Men', 'Men'], ['/collection?category=Kids', 'Kids'], ['/collection', 'Everything']]],
  ['Help', [['/orders', 'Track an order'], ['/orders', 'Returns'], ['/contact', 'Contact us']]],
  ['Company', [['/about', 'About us'], ['/profile', 'My account'], ['/wishlist', 'Wishlist']]],
]

function Footer() {
  // Shown only when the browser can install the store as an app
  const { canInstall, install } = useInstallPrompt()

  return (
    <footer className='mt-24 bg-sand/70 border-t border-line'>
      <div className='page py-14 grid gap-10 md:grid-cols-[1.6fr_1fr_1fr_1fr]'>
        <div className='max-w-sm'>
          <Wordmark />
          <p className='mt-4 text-sm text-muted leading-relaxed'>
            Everyday clothing for women, men and kids, chosen for comfort and made to last.
          </p>
          <div className='mt-5 text-sm flex flex-col items-start'>
            <a href={`tel:${CONTACT.phoneHref}`} className='py-1 hover:underline'>{CONTACT.phone}</a>
            <a href={`mailto:${CONTACT.email}`} className='py-1 hover:underline'>{CONTACT.email}</a>
          </div>
          {canInstall && (
            <div className='mt-6'>
              <button type='button' onClick={install} className='btn btn-outline btn-sm'>Install the app</button>
              <p className='mt-2 text-xs text-muted'>Opens from your home screen like an app, and loads faster.</p>
            </div>
          )}
        </div>

        {COLUMNS.map(([heading, links]) => (
          <div key={heading}>
            <p className='text-xs font-semibold uppercase tracking-[0.16em] text-muted mb-4'>{heading}</p>
            <ul className='flex flex-col gap-2.5 text-sm'>
              {links.map(([to, label]) => (
                <li key={label}><Link to={to} className='hover:text-accent transition-colors'>{label}</Link></li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className='border-t border-line'>
        <p className='page py-5 text-xs text-muted flex flex-wrap justify-between gap-2'>
          <span>© {new Date().getFullYear()} Z-Collections. All rights reserved.</span>
          <span>Prices in Indian rupees, including taxes.</span>
        </p>
      </div>
    </footer>
  )
}

export default Footer
