import { Link } from 'react-router-dom'
import { Tag, Wallet, Landmark, Images, Settings } from 'lucide-react'
import CreatorPageLayout from '../components/creator/CreatorPageLayout'
import CreatorProfileContent from '../components/creator/CreatorProfileContent'

// On phones the Profile tab of the bottom bar is the way into the creator's account pages
// (the desktop/tablet menus already list them), so link them here.
const ACCOUNT_LINKS = [
  { to: '/creator/rate-card',       label: 'Rate card', Icon: Tag },
  { to: '/creator/transactions',    label: 'Earnings',  Icon: Wallet },
  { to: '/creator/payout-settings', label: 'Payouts',   Icon: Landmark },
  { to: '/creator/portfolio',       label: 'Portfolio', Icon: Images },
  { to: '/creator/settings',        label: 'Settings',  Icon: Settings },
]

export default function CreatorProfilePage() {
  return (
    <CreatorPageLayout maxWidth="max-w-7xl">
      <nav aria-label="Account" className="md:hidden -mx-1 mb-4 flex gap-2 overflow-x-auto pb-1"
        style={{ scrollbarWidth: 'none' }}>
        {ACCOUNT_LINKS.map(({ to, label, Icon }) => (
          <Link key={to} to={to}
            className="flex-shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-full text-sm font-semibold bg-white"
            style={{ border: '1px solid #e9d5ff', color: '#4c1d95' }}>
            <Icon className="w-4 h-4" style={{ color: '#7c3aed' }} /> {label}
          </Link>
        ))}
      </nav>
      <CreatorProfileContent />
    </CreatorPageLayout>
  )
}
