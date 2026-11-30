import Navbar from '../components/Navbar'
import SupportTab from '../components/creator/SupportTab'

export default function CreatorSupportPage() {
  return (
    <>
      <Navbar />
      <div className="min-h-screen" style={{ backgroundColor: '#f3eeff' }}>
        <div className="max-w-3xl mx-auto px-4 py-8">
          <SupportTab />
        </div>
      </div>
    </>
  )
}
