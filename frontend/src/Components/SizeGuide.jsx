import React, { useRef, useState } from 'react'
import { sizeChart, fitVerdict } from '../utils/sizeGuide'
import { CloseIcon } from './Icons'

// Three-part bar of how reviewers said the size felt
export function FitMeter({ fit }) {
  const verdict = fitVerdict(fit)
  if (!verdict) return null
  const parts = [['small', 'Runs small'], ['true', 'True to size'], ['large', 'Runs large']]
  return (
    <div>
      <p className='text-sm'>
        <span className='font-semibold'>{verdict.text}</span>{' '}
        <span className='text-muted'>({verdict.count} of {verdict.total} reviewer{verdict.total === 1 ? '' : 's'})</span>
      </p>
      <div className='mt-2 grid grid-cols-3 gap-1' aria-hidden='true'>
        {parts.map(([key]) => (
          <span key={key} className='h-1.5 rounded-full bg-gray-200 overflow-hidden'>
            <span className='block h-full bg-ink' style={{ width: `${(fit[key] / verdict.total) * 100}%` }} />
          </span>
        ))}
      </div>
      <div className='mt-1 grid grid-cols-3 gap-1 text-[11px] text-muted'>
        {parts.map(([key, label], index) => (
          <span key={key} className={index === 1 ? 'text-center' : index === 2 ? 'text-right' : ''}>{label}</span>
        ))}
      </div>
    </div>
  )
}

// "Size guide" button that opens the chart for this product in a dialog
function SizeGuide({ product, fit }) {
  const dialog = useRef(null)
  const [unit, setUnit] = useState('in')
  const chart = sizeChart(product, unit)
  const close = () => dialog.current?.close()

  return (
    <>
      <button
        type='button'
        onClick={() => dialog.current?.showModal()}
        className='text-sm text-ink underline underline-offset-4 decoration-gray-300 hover:decoration-ink cursor-pointer py-1'
      >
        Size guide
      </button>

      <dialog
        ref={dialog}
        aria-labelledby='size-guide-title'
        // A click on the dimmed backdrop (outside the panel) closes it
        onClick={(event) => { if (event.target === dialog.current) close() }}
        className='m-auto w-[min(36rem,calc(100%-2rem))] max-h-[calc(100%-2rem)] rounded-2xl bg-paper text-ink p-0 shadow-xl backdrop:bg-ink/50'
      >
        <div className='p-6 sm:p-8'>
          <div className='flex items-start justify-between gap-4'>
            <div>
              <p className='eyebrow'>{product.category} · {product.subCategory}</p>
              <h2 id='size-guide-title' className='font-display text-2xl sm:text-3xl mt-1'>Size guide</h2>
            </div>
            <button type='button' onClick={close} className='w-10 h-10 -mr-2 -mt-1 rounded-full flex items-center justify-center hover:bg-sand cursor-pointer' aria-label='Close size guide'>
              <CloseIcon className='w-5 h-5' />
            </button>
          </div>

          {fit && fitVerdict(fit) && (
            <div className='card p-4 mt-5'>
              <FitMeter fit={fit} />
            </div>
          )}

          <div className='flex items-center justify-between gap-3 mt-6 mb-3'>
            <p className='text-sm text-muted'>Body measurements</p>
            <div className='flex rounded-full border border-gray-300 p-0.5 text-xs font-semibold' role='group' aria-label='Units'>
              {[['in', 'Inches'], ['cm', 'Centimetres']].map(([value, label]) => (
                <button
                  key={value}
                  type='button'
                  onClick={() => setUnit(value)}
                  aria-pressed={unit === value}
                  className={`rounded-full px-3 py-1.5 cursor-pointer ${unit === value ? 'bg-ink text-paper' : 'text-gray-600 hover:text-ink'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className='overflow-x-auto rounded-xl border border-line bg-white'>
            <table className='w-full text-sm text-left'>
              <thead className='bg-gray-50 text-xs uppercase tracking-wider text-muted'>
                <tr>
                  <th scope='col' className='px-4 py-3 font-semibold'>Size</th>
                  {chart.columns.map((column) => <th key={column.key} scope='col' className='px-4 py-3 font-semibold whitespace-nowrap'>{column.label}</th>)}
                </tr>
              </thead>
              <tbody className='divide-y divide-line'>
                {chart.rows.map((row) => (
                  <tr key={row.size}>
                    <th scope='row' className='px-4 py-3 font-semibold'>{row.size}</th>
                    {row.values.map((value, index) => <td key={index} className='px-4 py-3 tabular-nums'>{value}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3 className='text-sm font-semibold mt-6 mb-2'>How to measure</h3>
          <dl className='grid gap-2 text-sm'>
            {chart.howTo.map(([label, text]) => (
              <div key={label} className='flex gap-2'>
                <dt className='font-medium shrink-0'>{label}:</dt>
                <dd className='text-gray-600'>{text}</dd>
              </div>
            ))}
          </dl>
          <p className='text-xs text-muted mt-5'>Between two sizes? Pick the larger one for a relaxed fit. Returns are free within the return window.</p>
        </div>
      </dialog>
    </>
  )
}

export default SizeGuide
