import Navbar from '../components/Navbar'
import CreatorProfileContent from '../components/creator/CreatorProfileContent'

export default function CreatorProfilePage() {
  return (
    <>
      <Navbar />
      <div className="min-h-screen" style={{ backgroundColor: '#f3eeff' }}>
        <div className="max-w-4xl mx-auto px-4 py-8">
          <CreatorProfileContent />
        </div>
      </div>
    </>
  )
}
