import Navbar from '../components/Navbar'
import RateCardTab from '../components/creator/RateCardTab'

export default function CreatorRateCardPage() {
  return (
    <>
      <Navbar />
      <div className="min-h-screen" style={{ backgroundColor: '#f3eeff' }}>
        <div className="max-w-5xl mx-auto px-4 py-8">
          <RateCardTab />
        </div>
      </div>
    </>
  )
}
