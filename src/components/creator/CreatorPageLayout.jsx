import Navbar from '../Navbar'

export default function CreatorPageLayout({ children, maxWidth = 'max-w-7xl' }) {
  return (
    <>
      <Navbar />
      <div className="min-h-screen pt-16" style={{ backgroundColor: '#f3eeff' }}>
        <div className={`${maxWidth} mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-10`}>
          {children}
        </div>
      </div>
    </>
  )
}
