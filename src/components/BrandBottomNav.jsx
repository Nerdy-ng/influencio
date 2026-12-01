import { useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { Search, Megaphone, ShoppingBag, Mail, Heart } from 'lucide-react'

// Brand mobile tab bar (phones only). Fixed to the bottom of the screen on every brand
// page — the dashboard tabs and the separate My Campaigns pages. Pages that show it need
// ~6rem of bottom padding on phones (pb-24 md:pb-…) so content isn't hidden behind it.
export const BRAND_TABS = [
  { id: 'talents',      label: 'Find',      Icon: Search,      routed: '/brand/find-creators' },
  { id: 'my-campaigns', label: 'Campaigns', Icon: Megaphone,   routed: '/brand/my-campaigns' },
  { id: 'collabs',      label: 'Collabs',   Icon: ShoppingBag },
  { id: 'messages',     label: 'Messages',  Icon: Mail },
  { id: 'favorites',    label: 'Saved',     Icon: Heart },
]

// active: id of the highlighted tab. onSelectTab: optional — when given (inside the
// dashboard) dashboard tabs switch in place instead of navigating.
export default function BrandBottomNav({ active, onSelectTab }) {
  const navigate = useNavigate()
  const location = useLocation()

  // Reserve room at the bottom of the page (phones only, see index.css) so the last
  // content and the footer links aren't hidden behind the fixed bar.
  useEffect(() => {
    document.body.classList.add('has-brand-bottom-nav')
    return () => document.body.classList.remove('has-brand-bottom-nav')
  }, [])

  return (
    <nav className="fixed bottom-0 left-0 right-0 md:hidden z-40 flex" aria-label="Brand navigation"
      style={{
        backgroundColor: 'var(--b-brandDashBg, #0e0020)',
        borderTop: '1px solid rgba(196,181,253,0.15)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
      }}>
      {BRAND_TABS.map(({ id, label, Icon, routed }) => {
        const isActive = active === id
        return (
          <button key={id} type="button" aria-current={isActive ? 'page' : undefined}
            onClick={() => {
              if (routed) { navigate(routed); return }
              if (onSelectTab && location.pathname === '/brand-dashboard') onSelectTab(id)
              else navigate(`/brand-dashboard?tab=${id}`)
            }}
            className="flex-1 flex flex-col items-center gap-1 py-2.5 text-[10px] font-bold transition-colors"
            style={{ color: isActive ? '#c084fc' : 'rgba(196,181,253,0.4)' }}>
            <Icon className="w-5 h-5" />
            {label}
          </button>
        )
      })}
    </nav>
  )
}
