import React from 'react'
import { useContext, useState, useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'react-toastify'
import { ShopContext } from '../Context/ShopContext'
import Title from '../Components/Title'
import ProductItem, { ProductGrid, ProductSkeletons } from '../Components/ProductItem'
import { CloseIcon, FilterIcon } from '../Components/Icons'
import { isSoldOut } from '../utils/product'

const PAGE_SIZE = 12
const CATEGORIES = ['Men', 'Women', 'Kids']
const TYPES = ['Topwear', 'Bottomwear', 'Winterwear']
const SORTS = [
  ['relevant', 'Recommended'],
  ['newest', 'Newest'],
  ['price-asc', 'Price: low to high'],
  ['price-desc', 'Price: high to low'],
  ['rating', 'Top rated'],
]

// Adds the value if it's missing, removes it if it's there
const toggled = (list, value) => list.includes(value) ? list.filter(item => item !== value) : [...list, value]

// Values from a link such as /collection?category=Men,Women that are on the allowed list
const fromQuery = (params, name, allowed) => (params.get(name) || '').split(',').filter(value => allowed.includes(value))

// Page numbers to show: the first, the last, and those next to the current page,
// with '…' where numbers are skipped. e.g. 1 … 4 5 6 … 12
const pageNumbers = (current, total) => {
  const shown = [...new Set([1, current - 1, current, current + 1, total])]
    .filter(number => number >= 1 && number <= total)
    .sort((a, b) => a - b)
  return shown.flatMap((number, index) =>
    index > 0 && number - shown[index - 1] > 1 ? ['…', number] : [number])
}

// Checkboxes for category and type
function CheckGroup({ title, options, selected, onToggle }) {
  return (
    <fieldset className='py-5 border-b border-line'>
      <legend className='float-left w-full text-xs font-semibold uppercase tracking-[0.14em] text-muted mb-3'>{title}</legend>
      <div className='clear-left flex flex-col gap-2.5 text-sm'>
        {options.map(option => (
          <label key={option} className='flex items-center gap-3 cursor-pointer'>
            <input type='checkbox' className='w-4 h-4 accent-ink cursor-pointer' checked={selected.includes(option)} onChange={() => onToggle(option)} />
            {option}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

// Pill buttons for sizes and colours, where there can be many short options
function PillGroup({ title, options, selected, onToggle, format = (value) => value }) {
  if (options.length === 0) return null
  return (
    <fieldset className='py-5 border-b border-line'>
      <legend className='float-left w-full text-xs font-semibold uppercase tracking-[0.14em] text-muted mb-3'>{title}</legend>
      <div className='clear-left flex flex-wrap gap-2'>
        {options.map(option => {
          const on = selected.includes(option)
          return (
            <label key={option} className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent ${on ? 'bg-ink border-ink text-paper' : 'bg-white border-gray-300 hover:border-ink'}`}>
              <input type='checkbox' className='sr-only' checked={on} onChange={() => onToggle(option)} />
              {format(option)}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

function CollectionView({ initial }) {
  const { backendUrl, search, showSearch } = useContext(ShopContext)

  const [showFilter, setShowFilter] = useState(false)
  const [category, setCategory] = useState(initial.category)
  const [subCategory, setSubCategory] = useState(initial.subCategory)
  const [sizes, setSizes] = useState([])
  const [colors, setColors] = useState([])
  const [sortType, setSortType] = useState(initial.sort)
  const [page, setPage] = useState(1)

  // What the search box says, once the customer stops typing for a moment
  const [query, setQuery] = useState('')

  const [result, setResult] = useState({ products: [], total: 0, pages: 1 })
  const [loading, setLoading] = useState(true)
  const [options, setOptions] = useState({ sizes: [], colors: [] })

  // Any change to the filters starts again from page 1
  const updateFilter = (setter) => (value) => {
    setter(prev => toggled(prev, value))
    setPage(1)
  }

  useEffect(() => {
    axios.get(backendUrl + '/api/product/filters')
      .then(({ data }) => {
        if (data.success) setOptions({ sizes: data.sizes, colors: data.colors })
      })
      .catch(error => console.log(error))
  }, [backendUrl])

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(showSearch ? search.trim() : '')
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [search, showSearch])

  useEffect(() => {
    // Ignore a response that arrives after the filters have changed again
    let current = true

    const params = { page, limit: PAGE_SIZE, sort: sortType }
    if (query) params.q = query
    if (category.length) params.category = category.join(',')
    if (subCategory.length) params.subCategory = subCategory.join(',')
    if (sizes.length) params.size = sizes.join(',')
    if (colors.length) params.color = colors.join(',')

    const load = async () => {
      setLoading(true)
      try {
        const { data } = await axios.get(backendUrl + '/api/product/list', { params })
        if (!current) return
        if (data.success) {
          setResult({ products: data.products, total: data.total, pages: data.pages })
        } else {
          toast.error(data.message)
        }
      } catch (error) {
        console.log(error)
        if (current) toast.error(error.message)
      } finally {
        if (current) setLoading(false)
      }
    }
    load()

    return () => { current = false }
  }, [backendUrl, query, category, subCategory, sizes, colors, sortType, page])

  // Close the phone filter panel with Escape
  useEffect(() => {
    if (!showFilter) return
    const onKey = (event) => event.key === 'Escape' && setShowFilter(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showFilter])

  // Every chosen filter, so each can be removed with one click
  const chips = [
    ...category.map(value => [value, () => updateFilter(setCategory)(value)]),
    ...subCategory.map(value => [value, () => updateFilter(setSubCategory)(value)]),
    ...sizes.map(value => [`Size ${value}`, () => updateFilter(setSizes)(value)]),
    ...colors.map(value => [value, () => updateFilter(setColors)(value)]),
  ]
  const clearFilters = () => {
    setCategory([])
    setSubCategory([])
    setSizes([])
    setColors([])
    setPage(1)
  }

  const goToPage = (number) => {
    setPage(number)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const heading = category.length === 1 ? `${category[0]}'s clothing` : 'All clothing'
  const countText = loading ? 'Loading…' : `${result.total} product${result.total === 1 ? '' : 's'}`

  const filters = (
    <>
      <CheckGroup title='Category' options={CATEGORIES} selected={category} onToggle={updateFilter(setCategory)} />
      <CheckGroup title='Type' options={TYPES} selected={subCategory} onToggle={updateFilter(setSubCategory)} />
      <PillGroup title='Size (in stock)' options={options.sizes} selected={sizes} onToggle={updateFilter(setSizes)} />
      <PillGroup title='Colour' options={options.colors} selected={colors} onToggle={updateFilter(setColors)} />
    </>
  )

  return (
    <div className='pt-8 sm:pt-10'>
      <div className='flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-line'>
        <Title as='h1' size='page' eyebrow='Shop' title={heading} />
        <p className='text-sm text-muted' aria-live='polite'>
          {countText}
          {query && !loading && <> for “{query}”</>}
        </p>
      </div>

      <div className='flex gap-10 pt-6'>
        {/* One filter panel: beside the products on wide screens, a slide-in panel on smaller ones */}
        <div className={`fixed inset-0 z-40 lg:static lg:z-auto lg:w-60 lg:shrink-0 ${showFilter ? '' : 'pointer-events-none lg:pointer-events-auto'}`}>
          <div onClick={() => setShowFilter(false)} className={`lg:hidden absolute inset-0 bg-ink/40 transition-opacity ${showFilter ? 'opacity-100' : 'opacity-0'}`} />
          <aside
            aria-label='Filters'
            className={`absolute inset-y-0 right-0 w-[88%] max-w-sm bg-paper flex flex-col transition-[transform,visibility] duration-300 lg:w-auto lg:max-w-none lg:bg-transparent lg:visible lg:translate-x-0 lg:sticky lg:top-24 lg:-mt-5 ${showFilter ? 'translate-x-0 visible' : 'translate-x-full invisible'}`}
          >
            <div className='lg:hidden flex items-center justify-between px-5 h-16 border-b'>
              <p className='font-display text-xl'>Filters</p>
              <button type='button' onClick={() => setShowFilter(false)} className='w-10 h-10 rounded-full flex items-center justify-center hover:bg-sand cursor-pointer' aria-label='Close filters'>
                <CloseIcon />
              </button>
            </div>
            <div className='flex-1 overflow-y-auto px-5 lg:px-0 lg:overflow-visible'>{filters}</div>
            <div className='lg:hidden p-4 border-t flex gap-3'>
              <button type='button' onClick={clearFilters} className='btn btn-outline flex-1' disabled={chips.length === 0}>Clear</button>
              <button type='button' onClick={() => setShowFilter(false)} className='btn btn-primary flex-[2]'>
                {loading ? 'Show products' : `Show ${result.total} product${result.total === 1 ? '' : 's'}`}
              </button>
            </div>
          </aside>
        </div>

        <div className='flex-1 min-w-0'>
          <div className='flex flex-wrap items-center gap-2 mb-6'>
            <button type='button' onClick={() => setShowFilter(true)} className='btn btn-outline btn-sm lg:hidden'>
              <FilterIcon className='w-4 h-4' /> Filters{chips.length > 0 && ` (${chips.length})`}
            </button>
            {chips.map(([label, remove]) => (
              <button
                key={label}
                onClick={remove}
                className='chip cursor-pointer hover:border-ink'
                aria-label={`Remove filter ${label}`}
              >
                {label} <CloseIcon className='w-3 h-3' />
              </button>
            ))}
            {chips.length > 1 && (
              <button onClick={clearFilters} className='text-xs link ml-1'>Clear all</button>
            )}
            <label className='ml-auto flex items-center gap-2 text-sm'>
              <span className='text-muted hidden sm:inline'>Sort by</span>
              <select
                value={sortType}
                onChange={(e) => { setSortType(e.target.value); setPage(1) }}
                className='rounded-full border border-gray-300 bg-white text-sm pl-4 pr-8 py-2 cursor-pointer'
                aria-label='Sort products'
              >
                {SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
          </div>

          {!loading && result.products.length === 0 ? (
            <div className='card py-20 px-6 text-center'>
              <p className='font-display text-2xl mb-2'>Nothing here yet</p>
              <p className='text-muted mb-6'>No products match{query ? ` “${query}”` : ' these filters'}.</p>
              {chips.length > 0 && (
                <button onClick={clearFilters} className='btn btn-primary'>Clear filters</button>
              )}
            </div>
          ) : (
            <ProductGrid columns='md:grid-cols-3 xl:grid-cols-4' className={`transition-opacity ${loading && result.products.length ? 'opacity-50' : ''}`}>
              {loading && result.products.length === 0 && <ProductSkeletons count={8} />}
              {result.products.map((item) => (
                <ProductItem key={item._id} name={item.name} id={item._id} price={item.price} image={item.image} rating={item.ratingAvg} reviews={item.ratingCount} soldOut={isSoldOut(item)} />
              ))}
            </ProductGrid>
          )}

          {result.pages > 1 && (
            <nav className='flex flex-wrap justify-center items-center gap-1.5 mt-14 text-sm' aria-label='Pages'>
              <button onClick={() => goToPage(page - 1)} disabled={page === 1} className='btn btn-ghost btn-sm'>
                Prev
              </button>
              {pageNumbers(page, result.pages).map((number, index) => number === '…' ? (
                <span key={`gap-${index}`} className='px-1 text-gray-400'>…</span>
              ) : (
                <button
                  key={number}
                  onClick={() => goToPage(number)}
                  aria-current={number === page ? 'page' : undefined}
                  className={`w-9 h-9 rounded-full cursor-pointer transition-colors ${number === page ? 'bg-ink text-paper' : 'hover:bg-sand'}`}
                >
                  {number}
                </button>
              ))}
              <button onClick={() => goToPage(page + 1)} disabled={page === result.pages} className='btn btn-ghost btn-sm'>
                Next
              </button>
            </nav>
          )}
        </div>
      </div>

    </div>
  )
}

// A link such as /collection?category=Men&sort=newest opens the shop with those picked.
// Following another such link starts the page afresh.
function Collection() {
  const { search } = useLocation()
  const params = new URLSearchParams(search)
  const initial = {
    category: fromQuery(params, 'category', CATEGORIES),
    subCategory: fromQuery(params, 'type', TYPES),
    sort: SORTS.some(([value]) => value === params.get('sort')) ? params.get('sort') : 'relevant',
  }
  return <CollectionView key={search} initial={initial} />
}

export default Collection
