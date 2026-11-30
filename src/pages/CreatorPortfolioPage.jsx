import Navbar from '../components/Navbar'
import CreatorPortfolioContent from '../components/creator/CreatorPortfolioContent'

export default function CreatorPortfolioPage() {
  return (
    <>
      <Navbar />
      <div className="min-h-screen" style={{ backgroundColor: '#f3eeff' }}>
        <div className="max-w-5xl mx-auto px-4 py-8">
          <CreatorPortfolioContent />
        </div>
      </div>
    </>
  )
}
