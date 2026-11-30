import Navbar from '../components/Navbar'
import TransactionsTab from '../components/creator/TransactionsTab'

export default function CreatorTransactionsPage() {
  return (
    <>
      <Navbar />
      <div className="min-h-screen" style={{ backgroundColor: '#f3eeff' }}>
        <div className="max-w-5xl mx-auto px-4 py-8">
          <TransactionsTab />
        </div>
      </div>
    </>
  )
}
