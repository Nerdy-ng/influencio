import Navbar from '../components/Navbar'
import InviteTab from '../components/InviteTab'

export default function CreatorInvitePage() {
  return (
    <>
      <Navbar />
      <div className="min-h-screen" style={{ backgroundColor: '#f3eeff' }}>
        <div className="max-w-2xl mx-auto px-4 py-8">
          <InviteTab userType="talent" />
        </div>
      </div>
    </>
  )
}
