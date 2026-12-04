import React from 'react'
import { useContext, useState, useEffect } from 'react'
import axios from 'axios'
import { toast } from 'react-toastify'
import { ShopContext } from '../Context/ShopContext'
import { assets } from '../assets/assets'
import Title from '../Components/Title'
import ProductItem, { ProductSkeletons } from '../Components/ProductItem'
import { isSoldOut } from '../utils/product'

const PAGE_SIZE = 12
const CATEGORIES = ['Men', 'Women', 'Kids']
const TYPES = ['Topwear', 'Bottomwear', 'Winterwear']

// Adds the value if it's missing, removes it if it's there
const toggled = (list, value) => list.includes(value) ? list.filter(item => item !== value) : [...list, value]

// Page numbers to show: the first, the last, and those next to the current page,
// with '…' where numbers are skipped. e.g. 1 … 4 5 6 … 12
const pageNumbers = (current, total) => {
  const shown = [...new Set([1, current - 1, current, current + 1, total])]
    .filter(number => number >= 1 && number <= total)
    .sort((a, b) => a - b)
  return shown.flatMap((number, index) =>
    index > 0 && number - shown[index - 1] > 1 ? ['…', number] : [number])
}

function FilterGroup({ title, options, selected, onToggle, visible }) {
  if (options.length === 0) return null
  return (
    <div className={`border border-gray-300 pl-5 py-3 mt-6 ${visible ? '' : 'hidden'} sm:block`}>
      <p className='font-medium mb-3 text-sm'>{title}</p>
      <div className='flex flex-col gap-2 text-sm text-gray-700 font-light'>
        {options.map(option => (
          <label key={option} className='flex gap-2 cursor-pointer'>
            <input
              type="checkbox"
              className='w-3'
              checked={selected.includes(option)}
              onChange={() => onToggle(option)}
            />
            {option}
          </label>
        ))}
      </div>
    </div>
  )
}

function Collection() {
  const { backendUrl, search, showSearch } = useContext(ShopContext)

  const [showFilter, setShowFilter] = useState(false)
  const [category, setCategory] = useState([])
  const [subCategory, setSubCategory] = useState([])
  const [sizes, setSizes] = useState([])
  const [colors, setColors] = useState([])
  const [sortType, setSortType] = useState('relevant')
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

  return (
    <div className='flex flex-col sm:flex-row gap-1 sm:gap-10 pt-10 border-t'>

      {/* Filter Section */}
      <div className='min-w-60'>

        <p
          onClick={() => setShowFilter(!showFilter)}
          className='my-2 text-xl flex items-center cursor-pointer gap-2'
        >
          FILTER
          <img
            className={`h-3 sm:hidden ${showFilter ? 'rotate-90' : ''}`}
            src={assets.dropdown_icon}
            alt=""
          />
        </p>

        <FilterGroup title='CATEGORY' options={CATEGORIES} selected={category} onToggle={updateFilter(setCategory)} visible={showFilter} />
        <FilterGroup title='TYPE' options={TYPES} selected={subCategory} onToggle={updateFilter(setSubCategory)} visible={showFilter} />
        <FilterGroup title='SIZE (IN STOCK)' options={options.sizes} selected={sizes} onToggle={updateFilter(setSizes)} visible={showFilter} />
        <FilterGroup title='COLOUR' options={options.colors} selected={colors} onToggle={updateFilter(setColors)} visible={showFilter} />

      </div>

      {/* Products List Section */}

      <div className='flex-1'>

        <div className='flex flex-wrap gap-3 justify-between items-start text-base sm:text-2xl mb-4'>
          <Title text1={'ALL'} text2={'COLLECTION'} />

          <select
            value={sortType}
            onChange={(e) => { setSortType(e.target.value); setPage(1) }}
            className='border border-gray-300 text-sm px-2 py-2 max-w-full'
            aria-label='Sort products'
          >
            <option value="relevant">Sort by: Relevant</option>
            <option value="newest">Sort by: Newest</option>
            <option value="price-asc">Sort by: Price - Low to High</option>
            <option value="price-desc">Sort by: Price - High to Low</option>
          </select>
        </div>

        <div className='flex flex-wrap items-center gap-2 mb-4 text-sm'>
          <p className='text-gray-500 mr-2'>
            {loading ? 'Loading…' : `${result.total} product${result.total === 1 ? '' : 's'}`}
            {query && !loading && <> for “{query}”</>}
          </p>
          {chips.map(([label, remove]) => (
            <button
              key={label}
              onClick={remove}
              className='flex items-center gap-1 border border-gray-300 rounded-full px-3 py-0.5 text-xs cursor-pointer hover:border-black'
              aria-label={`Remove filter ${label}`}
            >
              {label} <span aria-hidden='true'>×</span>
            </button>
          ))}
          {chips.length > 1 && (
            <button onClick={clearFilters} className='text-xs underline cursor-pointer'>Clear all</button>
          )}
        </div>

        {!loading && result.products.length === 0 ? (
          <div className='text-gray-500 py-20 text-center'>
            <p className='mb-4'>No products match{query ? ` “${query}”` : ''}.</p>
            {chips.length > 0 && (
              <button onClick={clearFilters} className='border border-black text-black px-6 py-2 text-sm cursor-pointer'>CLEAR FILTERS</button>
            )}
          </div>
        ) : (
          <div className={`grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 gap-y-6 transition-opacity ${loading && result.products.length ? 'opacity-50' : ''}`}>
            {loading && result.products.length === 0 && <ProductSkeletons count={8} />}
            {result.products.map((item) => (
              <ProductItem
                key={item._id}
                name={item.name}
                id={item._id}
                price={item.price}
                image={item.image}
                soldOut={isSoldOut(item)}
              />
            ))}
          </div>
        )}

        {result.pages > 1 && (
          <nav className='flex flex-wrap justify-center items-center gap-2 mt-10 text-sm' aria-label='Pages'>
            <button
              onClick={() => goToPage(page - 1)}
              disabled={page === 1}
              className='border px-3 py-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed'
            >
              Prev
            </button>
            {pageNumbers(page, result.pages).map((number, index) => number === '…' ? (
              <span key={`gap-${index}`} className='px-1 text-gray-400'>…</span>
            ) : (
              <button
                key={number}
                onClick={() => goToPage(number)}
                aria-current={number === page ? 'page' : undefined}
                className={`border px-3 py-1 cursor-pointer ${number === page ? 'bg-black text-white' : ''}`}
              >
                {number}
              </button>
            ))}
            <button
              onClick={() => goToPage(page + 1)}
              disabled={page === result.pages}
              className='border px-3 py-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed'
            >
              Next
            </button>
          </nav>
        )}

      </div>

    </div>
  )
}

export default Collection
