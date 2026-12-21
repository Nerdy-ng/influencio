import { useEffect, useState } from 'react'
import { loadAnalytics, readConsent, saveConsent } from '../lib/analyticsConsent'

// Asks before loading Google Analytics. Cookies needed to sign in and keep the site secure don't need consent.
export default function CookieConsent() {
  const [consent, setConsent] = useState(() => readConsent(typeof window !== 'undefined' ? window.localStorage : null))

  useEffect(() => { loadAnalytics(window, consent) }, [consent])

  if (consent) return null

  const choose = (value) => {
    saveConsent(window.localStorage, value)
    setConsent(value)
  }

  return (
    <div role="dialog" aria-live="polite" aria-label="Cookie choice"
      className="fixed bottom-4 left-4 right-4 z-[9999] mx-auto max-w-xl rounded-2xl bg-white p-4 shadow-lg"
      style={{ border: '1px solid #ede9fe' }}>
      <p className="text-sm leading-relaxed" style={{ color: '#4b5563' }}>
        We use cookies to keep you signed in and to keep Brandior secure. With your permission, we'd also like to use
        Google Analytics to understand how people use our website.{' '}
        <a href="/cookies" className="font-semibold underline" style={{ color: '#7c3aed' }}>Cookie Policy</a>
      </p>
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={() => choose('declined')}
          className="rounded-xl px-4 py-2 text-sm font-semibold" style={{ backgroundColor: '#f3e8ff', color: '#7c3aed' }}>
          No thanks
        </button>
        <button type="button" onClick={() => choose('accepted')}
          className="rounded-xl px-4 py-2 text-sm font-semibold text-white" style={{ backgroundColor: '#7c3aed' }}>
          Accept analytics
        </button>
      </div>
    </div>
  )
}
