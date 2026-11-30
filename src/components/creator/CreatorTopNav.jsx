import { NavLink } from 'react-router-dom'
import { CreditCard, LayoutDashboard, ImagePlus, Wallet, Building2, Settings, UserPlus, HelpCircle } from 'lucide-react'

const NAV_ITEMS = [
  { to: '/creator/rate-card',       label: 'Rate Card',       icon: CreditCard },
  { to: '/creator/profile',         label: 'My Profile',      icon: LayoutDashboard },
  { to: '/creator/portfolio',       label: 'Portfolio',        icon: ImagePlus },
  { to: '/creator/transactions',    label: 'Transactions',     icon: Wallet },
  { to: '/creator/payout-settings', label: 'Payout Settings', icon: Building2 },
  { to: '/creator/settings',        label: 'Settings',         icon: Settings },
  { to: '/creator/invite',          label: 'Invite Brands',   icon: UserPlus },
  { to: '/creator/support',         label: 'Support',          icon: HelpCircle },
]

export default function CreatorTopNav() {
  return (
    <div style={{ backgroundColor: 'white', borderBottom: '1px solid #e9d5ff' }}>
      <div className="max-w-6xl mx-auto px-4">
        <div className="flex overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center gap-1.5 px-4 py-3.5 text-sm font-semibold whitespace-nowrap border-b-2 transition-colors flex-shrink-0 ${
                  isActive
                    ? 'border-violet-600 text-violet-700'
                    : 'border-transparent hover:text-violet-600'
                }`
              }
              style={({ isActive }) => ({ color: isActive ? '#7c3aed' : 'rgba(15,0,32,0.5)' })}
            >
              <Icon className="w-4 h-4" />
              {label}
            </NavLink>
          ))}
        </div>
      </div>
    </div>
  )
}
