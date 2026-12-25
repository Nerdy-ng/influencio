// Google Analytics runs only after the visitor agrees in the cookie banner. The choice is kept in this browser.
export const GA_ID = 'G-QS84PCD2BH'
export const CONSENT_KEY = 'brandior_analytics_consent' // 'accepted' | 'declined'

export function readConsent(storage) {
  try {
    const v = storage?.getItem(CONSENT_KEY)
    return v === 'accepted' || v === 'declined' ? v : null
  } catch {
    return null
  }
}

export function saveConsent(storage, value) {
  if (value !== 'accepted' && value !== 'declined') return
  try { storage?.setItem(CONSENT_KEY, value) } catch { /* private mode: ask again next visit */ }
}

// Loads gtag.js once. Does nothing unless consent is 'accepted'.
export function loadAnalytics(win, consent) {
  if (consent !== 'accepted' || !win?.document) return false
  if (win.__brandiorGaLoaded) return true
  win.__brandiorGaLoaded = true
  win.dataLayer = win.dataLayer || []
  win.gtag = function gtag() { win.dataLayer.push(arguments) }
  win.gtag('js', new Date())
  win.gtag('config', GA_ID)
  const s = win.document.createElement('script')
  s.async = true
  s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`
  win.document.head.appendChild(s)
  return true
}
