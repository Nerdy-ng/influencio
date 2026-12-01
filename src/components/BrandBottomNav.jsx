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

  // Hide the bar while the user is typing. On phones the keyboard pushes fixed bars up on top
  // of the focused text box (Android) — same behaviour as native apps, which drop the tab bar
  // when the keyboard opens. Also hidden while a chat thread is open (MessagingPanel).
  useEffect(() => {
    const isTextField = el => el && (
      el.tagName === 'TEXTAREA' || el.isContentEditable || el.tagName === 'SELECT' ||
      (el.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file', 'image'].includes(el.type))
    )
    let timer
    const onFocusIn = e => { if (isTextField(e.target)) { clearTimeout(timer); document.body.classList.add('typing-in-field') } }
    // Delay so moving between fields doesn't make the bar flash back in.
    const onFocusOut = () => { clearTimeout(timer); timer = setTimeout(() => { if (!isTextField(document.activeElement)) document.body.classList.remove('typing-in-field') }, 150) }
    document.addEventListener('focusin', onFocusIn)
    document.addEventListener('focusout', onFocusOut)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('focusin', onFocusIn)
      document.removeEventListener('focusout', onFocusOut)
      document.body.classList.remove('typing-in-field')
    }
  }, [])

  return (
    <nav className="brand-bottom-nav fixed bottom-0 left-0 right-0 md:hidden z-40 flex" aria-label="Brand navigation"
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
