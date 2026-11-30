import Navbar from '../components/Navbar'
import PayoutSettingsTab from '../components/creator/PayoutSettingsTab'

export default function CreatorPayoutPage() {
  return (
    <>
      <Navbar />
      <div className="min-h-screen" style={{ backgroundColor: '#f3eeff' }}>
        <div className="max-w-5xl mx-auto px-4 py-8">
          <PayoutSettingsTab />
        </div>
      </div>
    </>
  )
}
