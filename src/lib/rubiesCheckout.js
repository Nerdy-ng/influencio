// Rubies card checkout (Interswitch Web Pay inline checkout): card, bank transfer and the other methods the
// checkout offers. Per the Rubies Card Payments API (POST /{stage}/baas-card-payment/initiate):
//   • load Interswitch's inline-checkout.js chosen by inline.mode (LIVE → newwebpay, TEST → sandbox);
//   • open it with window.webpayCheckout({ ...inline, onComplete }) — the inline block exactly as returned
//     (merchant_code, pay_item_id, txn_ref, amount in kobo, currency, mode, cust_*), never renamed;
//   • onComplete fires whenever the checkout closes (paid, declined or cancelled). It is not proof of payment:
//     the server confirms through Rubies' signed card.payment.completed webhook.
// The previous script (collections/javascript/plugin.js + PaymentEngine.init) now serves an HTML page, so the
// browser refused it ("Could not load payment SDK").

export const CHECKOUT_SCRIPTS = {
  LIVE: 'https://newwebpay.interswitchng.com/inline-checkout.js',
  TEST: 'https://newwebpay-sandbox.interswitchng.com/inline-checkout.js',
}

export function checkoutScriptFor(mode) {
  return String(mode ?? '').trim().toUpperCase() === 'TEST' ? CHECKOUT_SCRIPTS.TEST : CHECKOUT_SCRIPTS.LIVE
}

// The parameters handed to webpayCheckout: Rubies' inline block unchanged. Interswitch's script rejects a
// missing site_redirect_url, so only when Rubies leaves it out is it filled with the current page.
export function checkoutParams(inline, fallbackRedirectUrl) {
  if (!inline || typeof inline !== 'object') throw new Error('Payment setup failed. Please try again.')
  const params = { ...inline }
  if (typeof params.site_redirect_url !== 'string' || params.site_redirect_url === '') {
    params.site_redirect_url = fallbackRedirectUrl
  }
  return params
}

const LOAD_ERROR = 'Could not load payment SDK. Please try again.'

export function loadRubiesCheckout(mode) {
  const src = checkoutScriptFor(mode)
  return new Promise((resolve, reject) => {
    if (typeof window.webpayCheckout === 'function') { resolve(); return }
    const id = 'isw-inline-checkout'
    const existing = document.getElementById(id)
    if (existing && existing.getAttribute('src') === src) {
      existing.addEventListener('load', () => resolve())
      existing.addEventListener('error', () => reject(new Error(LOAD_ERROR)))
      return
    }
    if (existing) existing.parentNode?.removeChild(existing)
    const s = document.createElement('script')
    s.id  = id
    s.src = src
    s.onload  = () => (typeof window.webpayCheckout === 'function' ? resolve() : reject(new Error(LOAD_ERROR)))
    s.onerror = () => reject(new Error(LOAD_ERROR))
    document.head.appendChild(s)
  })
}

// Opens the checkout. Resolves once it is open; onComplete(response) is called when it closes.
export async function openRubiesCheckout(inline, onComplete) {
  const params = checkoutParams(inline, window.location.href)
  await loadRubiesCheckout(params.mode)
  window.webpayCheckout({ ...params, onComplete: (response) => onComplete?.(response) })
}

// Interswitch reports resp '00' when the card was approved. Anything else that it states explicitly means the
// customer did not complete the payment (declined or cancelled). No resp at all: unknown — wait for Rubies.
export function checkoutOutcome(response) {
  const resp = response && typeof response === 'object' ? (response.resp ?? response.responseCode ?? null) : null
  if (resp === null || resp === undefined || resp === '') return 'unknown'
  return String(resp) === '00' ? 'approved' : 'not_completed'
}
