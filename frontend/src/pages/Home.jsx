import React from 'react'
import Hero from '../Components/Hero'
import CategoryTiles from '../Components/CategoryTiles'
import LatestCollection from '../Components/LatestCollection'
import BestSeller from '../Components/BestSeller'
import OurPolicy from '../Components/OurPolicy'

function Home() {
  return (
    <div>
      <Hero />
      <CategoryTiles />
      <LatestCollection />
      <BestSeller />
      <OurPolicy />
    </div>
  )
}

export default Home
