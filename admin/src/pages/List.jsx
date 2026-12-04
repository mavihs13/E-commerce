import React, { useEffect, useState } from 'react'
import { backendUrl, currency } from '../App';
import axios from 'axios';
import { toast } from 'react-toastify';
import { Link } from 'react-router-dom';
import { apiError } from '../utils/apiError';

const PAGE_SIZE = 20

function StockList({ sizes }) {
  return (
    <span className='flex flex-wrap gap-x-2'>
      {sizes.map((entry) => (
        <span key={entry.size} className={entry.stock === 0 ? 'text-red-600 font-semibold' : entry.stock <= 5 ? 'text-amber-700' : ''}>
          {entry.size}: {entry.stock}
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

    axios.get(backendUrl + '/api/product/list', { params })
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
      const response = await axios.post(backendUrl + '/api/product/remove', { id: item._id }, { headers: { token } })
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

  return (
    <>
      <div className='flex flex-wrap items-center justify-between gap-3 mb-4'>
        <h1 className='text-lg'>
          Products <span className='text-sm text-gray-500'>{loading ? '' : `(${result.total})`}</span>
        </h1>
        <div className='flex flex-wrap gap-2'>
          <input
            type='search'
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder='Search by name, colour…'
            className='px-3 py-1.5 text-sm w-56'
            aria-label='Search products'
          />
          <select
            value={category}
            onChange={(e) => { setCategory(e.target.value); setPage(1) }}
            className='px-2 py-1.5 text-sm'
            aria-label='Category'
          >
            <option value=''>All categories</option>
            <option value='Men'>Men</option>
            <option value='Women'>Women</option>
            <option value='Kids'>Kids</option>
          </select>
          <Link to='/add' className='bg-black text-white text-sm px-4 py-1.5 rounded'>+ Add product</Link>
        </div>
      </div>

      <div className={`flex flex-col gap-2 ${loading ? 'opacity-60' : ''}`}>

        {/*--------List table title------*/}
        <div className='hidden md:grid grid-cols-[4rem_3fr_1fr_1fr_2fr_7rem] items-center gap-2 py-1 px-2 border bg-gray-100 text-sm'>
          <b>Image</b>
          <b>Name</b>
          <b>Category</b>
          <b>Price</b>
          <b>Stock</b>
          <b className='text-center'>Action</b>
        </div>

        {/*---------Product list-----*/}
        {result.products.map((item) => (
          <div className='grid grid-cols-[4rem_1fr_auto] md:grid-cols-[4rem_3fr_1fr_1fr_2fr_7rem] items-center gap-2 px-2 py-1 border text-sm bg-white' key={item._id}>
            <img className='w-12 h-14 object-cover bg-gray-100' src={item.image[0]} alt='' />
            <div>
              <p>{item.name}</p>
              {/* Category, price and stock fold under the name on small screens */}
              <div className='md:hidden text-xs text-gray-500 mt-1 flex flex-col gap-0.5'>
                <span>{item.category} · {currency}{item.price}</span>
                <StockList sizes={item.sizes} />
              </div>
            </div>
            <p className='hidden md:block'>{item.category}</p>
            <p className='hidden md:block'>{currency}{item.price}</p>
            <div className='hidden md:block'><StockList sizes={item.sizes} /></div>
            <p className='flex justify-end md:justify-center items-center gap-3'>
              <Link to={`/edit/${item._id}`} className='underline'>Edit</Link>
              <button
                type='button'
                onClick={() => removeProduct(item)}
                className='w-7 h-7 rounded-full hover:bg-red-50 hover:text-red-600 cursor-pointer text-lg leading-none'
                title='Remove'
                aria-label={`Remove ${item.name}`}
              >
                ×
              </button>
            </p>
          </div>
        ))}

        {!loading && result.products.length === 0 && (
          <p className='text-gray-500 py-10 text-center border bg-white'>
            {query || category ? 'No products match.' : 'No products yet. Add your first one.'}
          </p>
        )}
      </div>

      {result.pages > 1 && (
        <div className='flex items-center justify-center gap-3 mt-6 text-sm'>
          <button onClick={() => setPage(page - 1)} disabled={page === 1} className='border px-3 py-1 rounded bg-white cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed'>Prev</button>
          <span>Page {page} of {result.pages}</span>
          <button onClick={() => setPage(page + 1)} disabled={page === result.pages} className='border px-3 py-1 rounded bg-white cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed'>Next</button>
        </div>
      )}
    </>
  )
}

export default List
