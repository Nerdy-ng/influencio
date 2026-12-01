import { useEffect, useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { Search, Send, ShoppingBag, Mail, User } from 'lucide-react'
import { supabase } from '../lib/supabase'
import BottomTabBar from './BottomTabBar'

// Creator mobile tab bar (phones only) — mirrors the mobile app's creator tabs, minus Home
// (Find Work is the web home) and Alerts (the Navbar bell). Behaviour lives in BottomTabBar.
const TABS = [
  { id: 'find-work', label: 'Find Work', Icon: Search,      to: '/creator/find-work' },
  { id: 'pitches',   label: 'Pitches',   Icon: Send,        to: '/creator/pitches' },
  { id: 'collabs',   label: 'Collabs',   Icon: ShoppingBag, to: '/creator/collabs' },
  { id: 'messages',  label: 'Messages',  Icon: Mail,        to: '/creator/messages' },
  { id: 'profile',   label: 'Profile',   Icon: User,        to: '/creator/profile' },
]

// Account pages reached from the Profile tab keep it highlighted.
const PROFILE_PAGES = ['/creator/profile', '/creator/portfolio', '/creator/rate-card', '/creator/transactions',
  '/creator/payout-settings', '/creator/settings', '/creator/invite', '/creator/support']

function activeFor(pathname) {
  const tab = TABS.find(t => pathname === t.to || pathname.startsWith(t.to + '/'))
  if (tab) return tab.id
  if (PROFILE_PAGES.some(p => pathname.startsWith(p))) return 'profile'
  return null
}

export default function CreatorBottomNav() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [unread, setUnread] = useState(0)

  // Unread message count for the Messages badge (conversations.unread_talent).
  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) return
        const { data } = await supabase.from('conversations').select('unread_talent').eq('talent_id', user.id)
        if (!cancelled && data) setUnread(data.reduce((n, c) => n + (c.unread_talent || 0), 0))
      } catch { /* badge is optional */ }
    }
    load()
    const timer = setInterval(() => { if (!document.hidden) load() }, 60000)
    return () => { cancelled = true; clearInterval(timer) }
  }, [pathname])

  const tabs = TABS.map(t => t.id === 'messages' ? { ...t, badge: unread } : t)
  return (
    <BottomTabBar tabs={tabs} active={activeFor(pathname)} label="Creator navigation"
      onSelect={t => { if (pathname !== t.to) navigate(t.to) }} />
  )
}
