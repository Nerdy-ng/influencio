import { useNavigate, useLocation } from 'react-router-dom'
import { Search, Megaphone, ShoppingBag, Mail, Heart } from 'lucide-react'
import BottomTabBar from './BottomTabBar'

// Brand mobile tab bar (phones only) — on every brand page: the dashboard tabs, the
// separate My Campaigns pages and creator profiles. Behaviour lives in BottomTabBar.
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

  return (
    <BottomTabBar tabs={BRAND_TABS} active={active} label="Brand navigation"
      onSelect={({ id, routed }) => {
        if (routed) { navigate(routed); return }
        if (onSelectTab && location.pathname === '/brand-dashboard') onSelectTab(id)
        else navigate(`/brand-dashboard?tab=${id}`)
      }} />
  )
}
