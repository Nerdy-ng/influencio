import { useEffect } from 'react'

// Shared phone-only bottom tab bar (used by BrandBottomNav and CreatorBottomNav).
// Behaviour, like native apps:
//   • fixed to the bottom on phones (hidden from md up)
//   • reserves room at the bottom of the page (body.has-bottom-nav, index.css)
//   • hides while a text field is focused — on Android the keyboard pushes fixed bars
//     up over the field being typed in
//   • hides while a chat thread is open (MessagingPanel sets body.chat-thread-open)
//
// tabs: [{ id, label, Icon, badge? }] · active: id · onSelect(tab)
export default function BottomTabBar({ tabs, active, onSelect, label = 'Main navigation' }) {
  useEffect(() => {
    document.body.classList.add('has-bottom-nav')
    return () => document.body.classList.remove('has-bottom-nav')
  }, [])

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
    <nav className="app-bottom-nav fixed bottom-0 left-0 right-0 md:hidden z-40 flex" aria-label={label}
      style={{
        backgroundColor: 'var(--b-brandDashBg, #0e0020)',
        borderTop: '1px solid rgba(196,181,253,0.15)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
      }}>
      {tabs.map(tab => {
        const { id, label: text, Icon, badge } = tab
        const isActive = active === id
        return (
          <button key={id} type="button" aria-current={isActive ? 'page' : undefined}
            aria-label={badge ? `${text}, ${badge} unread` : undefined}
            onClick={() => onSelect(tab)}
            className="flex-1 min-w-0 flex flex-col items-center gap-1 py-2.5 text-[10px] font-bold transition-colors"
            style={{ color: isActive ? '#c084fc' : 'rgba(196,181,253,0.4)' }}>
            <span className="relative">
              <Icon className="w-5 h-5" />
              {badge > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center text-[9px] font-black text-white leading-none"
                  style={{ backgroundColor: '#F72585' }}>
                  {badge > 9 ? '9+' : badge}
                </span>
              )}
            </span>
            <span className="truncate max-w-full">{text}</span>
          </button>
        )
      })}
    </nav>
  )
}
