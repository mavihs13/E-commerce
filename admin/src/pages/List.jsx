import React, { useEffect, useState } from 'react'
import { currency } from '../App';
import { apiUrl } from '../utils/backendUrl';
import axios from 'axios';
import { toast } from 'react-toastify';
import { Link } from 'react-router-dom';
import { apiError } from '../utils/apiError';
import PageHeader from '../components/PageHeader';
import { PencilIcon, PlusIcon, SearchIcon, TrashIcon } from '../components/Icons';

const PAGE_SIZE = 20
// Sizes with this many or fewer left are marked as low
const LOW_STOCK = 5

function StockList({ sizes }) {
  return (
    <span className='flex flex-wrap gap-1'>
      {sizes.map((entry) => (
        <span
          key={entry.size}
          className={`pill ${entry.stock === 0 ? 'bg-red-50 text-red-700' : entry.stock <= LOW_STOCK ? 'bg-amber-50 text-amber-800' : 'bg-gray-100 text-gray-700'}`}
          title={entry.stock === 0 ? 'Sold out' : entry.stock <= LOW_STOCK ? 'Running low' : undefined}
        >
          {entry.size} <span className='font-semibold'>{entry.stock}</span>
        </span>
      ))}
    </span>
  )
}

const List = ({ token }) => {
  const [result, setResult] = useState({ products: [], total: 0, pages: 1 })
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [page, setPage] = useState(1)
  // Bumped after a product is removed, to load the page again
  const [reload, setReload] = useState(0)

  // Search once typing pauses
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [search])

  useEffect(() => {
    let current = true
    const params = { page, limit: PAGE_SIZE, sort: query ? 'relevant' : 'newest' }
    if (query) params.q = query
    if (category) params.category = category

    axios.get(apiUrl('/api/product/list'), { params })
      .then(({ data }) => {
        if (!current) return
        if (data.success) setResult({ products: data.products, total: data.total, pages: data.pages })
        else toast.error(data.message)
      })
      .catch((error) => current && toast.error(apiError(error)))
      .finally(() => current && setLoading(false))

    return () => { current = false }
  }, [query, category, page, reload])

  const removeProduct = async (item) => {
    if (!window.confirm(`Remove "${item.name}" from the store? This can't be undone.`)) return
    try {
      const response = await axios.post(apiUrl('/api/product/remove'), { id: item._id }, { headers: { token } })
      if (response.data.success) {
        toast.success(response.data.message)
        // Step back a page if this was the last product on it
        if (result.products.length === 1 && page > 1) setPage(page - 1)
        else setReload((count) => count + 1)
      } else {
        toast.error(response.data.message)
      }
    } catch (error) {
      toast.error(apiError(error))
    }
  }

  const countNote = loading && !result.total ? 'Loading…' : `${result.total} product${result.total === 1 ? '' : 's'}`

  return (
    <>
      <PageHeader title='Products' note={countNote}>
        <Link to='/add' className='btn btn-primary btn-sm'><PlusIcon className='w-4 h-4' /> Add product</Link>
      </PageHeader>

      <div className='flex flex-col sm:flex-row gap-2 mb-4'>
        <label className='relative flex-1 sm:max-w-sm'>
          <SearchIcon className='w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-muted pointer-events-none' />
          <input
            type='search'
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder='Search by name, colour…'
            className='field pl-10'
            aria-label='Search products'
          />
        </label>
        <select
          value={category}
          onChange={(e) => { setCategory(e.target.value); setPage(1) }}
          className='field sm:w-48 cursor-pointer'
          aria-label='Category'
        >
          <option value=''>All categories</option>
          <option value='Men'>Men</option>
          <option value='Women'>Women</option>
          <option value='Kids'>Kids</option>
        </select>
      </div>

      <div className={`card overflow-hidden transition-opacity ${loading ? 'opacity-60' : ''}`}>
        <div className='hidden md:grid grid-cols-[3.5rem_3fr_1fr_1fr_2.2fr_6.5rem] items-center gap-4 px-5 py-3 bg-gray-50 border-b border-line text-xs font-semibold uppercase tracking-wider text-muted'>
          <span className='sr-only'>Image</span>
          <span className='col-start-2'>Product</span>
          <span>Category</span>
          <span>Price</span>
          <span>Stock</span>
          <span className='text-right'>Actions</span>
        </div>

        <ul className='divide-y divide-line'>
          {result.products.map((item) => (
            <li className='grid grid-cols-[3.5rem_1fr_auto] md:grid-cols-[3.5rem_3fr_1fr_1fr_2.2fr_6.5rem] items-center gap-4 px-4 md:px-5 py-3 text-sm' key={item._id}>
              <img className='w-14 aspect-4/5 object-cover rounded-lg bg-gray-100' src={item.image[0]} alt='' />
              <div className='min-w-0'>
                <p className='font-medium leading-snug'>{item.name}</p>
                <p className='text-xs text-muted mt-0.5'>
                  {item.subCategory}
                  {item.bestSeller && <span className='pill bg-accent-soft text-accent ml-2 py-0'>Best seller</span>}
                </p>
                {/* Category, price and stock fold under the name on small screens */}
                <div className='md:hidden text-xs text-muted mt-2 flex flex-col gap-1.5'>
                  <span>{item.category} · <span className='text-ink font-medium'>{currency}{item.price}</span></span>
                  <StockList sizes={item.sizes} />
                </div>
              </div>
              <p className='hidden md:block text-gray-700'>{item.category}</p>
              <p className='hidden md:block font-medium'>{currency}{item.price}</p>
              <div className='hidden md:block'><StockList sizes={item.sizes} /></div>
              <div className='flex flex-col md:flex-row justify-end items-center gap-1'>
                <Link to={`/edit/${item._id}`} className='btn btn-ghost btn-sm' aria-label={`Edit ${item.name}`} title='Edit'>
                  <PencilIcon className='w-4 h-4' /> <span className='hidden xl:inline'>Edit</span>
                </Link>
                <button
                  type='button'
                  onClick={() => removeProduct(item)}
                  className='w-9 h-9 flex items-center justify-center rounded-full text-muted hover:bg-red-50 hover:text-red-700 cursor-pointer'
                  title='Remove'
                  aria-label={`Remove ${item.name}`}
                >
                  <TrashIcon className='w-4 h-4' />
                </button>
              </div>
            </li>
          ))}
        </ul>

        {!loading && result.products.length === 0 && (
          <div className='py-16 px-6 text-center'>
            <p className='font-display text-2xl mb-2'>{query || category ? 'No products match' : 'No products yet'}</p>
            <p className='text-sm text-muted mb-6'>{query || category ? 'Try another search or category.' : 'Add your first product to start selling.'}</p>
            {!query && !category && <Link to='/add' className='btn btn-primary btn-sm'><PlusIcon className='w-4 h-4' /> Add product</Link>}
          </div>
        )}
      </div>

      {result.pages > 1 && (
        <nav className='flex items-center justify-center gap-2 mt-8 text-sm' aria-label='Pages'>
          <button onClick={() => setPage(page - 1)} disabled={page === 1} className='btn btn-outline btn-sm'>Prev</button>
          <span className='px-3 text-muted'>Page {page} of {result.pages}</span>
          <button onClick={() => setPage(page + 1)} disabled={page === result.pages} className='btn btn-outline btn-sm'>Next</button>
        </nav>
      )}
    </>
  )
}

export default List
