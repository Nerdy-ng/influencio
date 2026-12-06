// Rubies card checkout (Interswitch PaymentEngine inline widget): card, bank transfer and the other methods
// the checkout offers. Same script and widget as wallet funding (BrandDashboard → Wallet).
export function loadRubiesCheckout() {
  return new Promise((resolve, reject) => {
    if (window.PaymentEngine) { resolve(); return }
    const existing = document.getElementById('interswitch-js')
    if (existing) {
      existing.addEventListener('load', () => resolve())
      existing.addEventListener('error', () => reject(new Error('Could not load payment SDK. Please try again.')))
      return
    }
    const s = document.createElement('script')
    s.id  = 'interswitch-js'
    s.src = 'https://newwebpay.interswitchng.com/collections/javascript/plugin.js'
    s.onload  = () => resolve()
    s.onerror = () => reject(new Error('Could not load payment SDK. Please try again.'))
    document.head.appendChild(s)
  })
}
