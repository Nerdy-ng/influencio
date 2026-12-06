// Display label for a Brandior fee rate: '10%', '7.5%' or '₦2,000' (fixed).
export function formatFeeRate(rate) {
  if (!rate) return ''
  const v = Number(rate.value)
  return rate.type === 'fixed' ? `₦${v.toLocaleString('en')}` : `${Number.isInteger(v) ? v : v.toFixed(2).replace(/\.?0+$/, '')}%`
}
