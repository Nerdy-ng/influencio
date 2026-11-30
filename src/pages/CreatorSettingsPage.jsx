import Navbar from '../components/Navbar'
import CreatorSettingsContent from '../components/creator/CreatorSettingsContent'

export default function CreatorSettingsPage() {
  return (
    <>
      <Navbar />
      <div className="min-h-screen" style={{ backgroundColor: '#f3eeff' }}>
        <div className="max-w-5xl mx-auto px-4 py-8">
          <CreatorSettingsContent />
        </div>
      </div>
    </>
  )
}
