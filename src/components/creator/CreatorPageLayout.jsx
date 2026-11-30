import Navbar from '../Navbar'
import CreatorTopNav from './CreatorTopNav'

export default function CreatorPageLayout({ children, maxWidth = 'max-w-5xl' }) {
  return (
    <>
      <Navbar />
      <CreatorTopNav />
      <div className="min-h-screen" style={{ backgroundColor: '#f3eeff' }}>
        <div className={`${maxWidth} mx-auto px-4 py-8`}>
          {children}
        </div>
      </div>
    </>
  )
}
