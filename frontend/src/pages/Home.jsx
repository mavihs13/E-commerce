import React from 'react'
import Hero from '../Components/Hero'
import CategoryTiles from '../Components/CategoryTiles'
import LatestCollection from '../Components/LatestCollection'
import BestSeller from '../Components/BestSeller'
import OurPolicy from '../Components/OurPolicy'
import RecentlyViewed from '../Components/RecentlyViewed'

function Home() {
  return (
    <div>
      <Hero />
      <CategoryTiles />
      <LatestCollection />
      <BestSeller />
      <RecentlyViewed className='mt-20' />
      <OurPolicy />
    </div>
  )
}

export default Home
