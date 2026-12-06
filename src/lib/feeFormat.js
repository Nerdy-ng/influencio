// Display label for a Brandior fee rate: '10%', '7.5%' or '₦2,000' (fixed).
export function formatFeeRate(rate) {
  if (!rate) return ''
  const v = Number(rate.value)
  return rate.type === 'fixed' ? `₦${v.toLocaleString('en')}` : `${Number.isInteger(v) ? v : v.toFixed(2).replace(/\.?0+$/, '')}%`
}

// What brands see the Brandior fee called, and what it pays for.
export const SERVICE_FEE_LABEL = 'Service fee'
export const SERVICE_FEE_NOTE = 'Covers secure payment, escrow protection until delivery, and Brandior support.'

// The fee the server would charge on `subtotal` at `rate`, rounded exactly as public._fee_amount does
// (round half away from zero on the exact amount). Display only: payments are always priced by the server.
export function serviceFeeFor(subtotal, rate) {
  const s = Number(subtotal)
  if (!(s > 0) || !rate) return 0
  const v = Number(rate.value) || 0
  if (rate.type === 'fixed') return Math.round(v)
  return Math.round((s * Math.round(v * 100)) / 10000)   // integer arithmetic: rates have at most 2 decimals
}
export const allInPrice = (subtotal, rate) => Number(subtotal || 0) + serviceFeeFor(subtotal, rate)
