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

// Creator FAQ answer about fees, from public_commission_rates() (one row: brand_type/brand_value/creator_type/creator_value).
export const FEE_FAQ_FALLBACK = 'Yes, creating a profile is completely free. Brandior keeps a small service fee only when you complete a paid collab, and you see the exact amount before you accept.'

function rateLabel(type, value) {
  if (type !== 'percent' && type !== 'fixed') return ''
  if (value === null || value === undefined || value === '') return ''
  const v = Number(value)
  if (!Number.isFinite(v) || v < 0) return ''
  return formatFeeRate({ type, value: v })
}

export function feeFaqAnswer(row) {
  if (!row) return FEE_FAQ_FALLBACK
  const creator = rateLabel(row.creator_type, row.creator_value)
  const brand = rateLabel(row.brand_type, row.brand_value)
  if (!creator || !brand) return FEE_FAQ_FALLBACK
  return `Yes, creating a profile is completely free. When you complete a paid collab, Brandior keeps ${creator} of your price as its service fee. Brands pay a separate ${brand} service fee on top, so it never comes out of your earnings.`
}
