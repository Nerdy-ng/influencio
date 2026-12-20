// Creator page FAQ: the "How do I get paid?" answer. Pure (no network) so it can be tested on its own.
// The minimum withdrawal comes from public_platform_minimums() rows ({ kind, amount, since }); when there is no
// usable withdrawal row the last sentence is left out rather than showing a typed-in amount.
const PAYOUT_FAQ_BASE =
  'Payment is held securely when a brand books you. Once you deliver and the brand approves your work, your earnings ' +
  'are held for 7 days and then become available to withdraw to your bank account. If the brand doesn\u2019t respond ' +
  'within 3 days of delivery, your work is approved automatically. Your first withdrawal needs a quick identity check'

export function withdrawalMinimumFromRows(rows) {
  if (!Array.isArray(rows)) return null
  const row = rows.find(r => r && r.kind === 'withdrawal')
  if (!row || row.amount === null || row.amount === undefined || row.amount === '') return null
  const n = Number(row.amount)
  return Number.isFinite(n) && n > 0 ? n : null
}

export function payoutFaqAnswer(rows) {
  const min = withdrawalMinimumFromRows(rows)
  if (min === null) return `${PAYOUT_FAQ_BASE}.`
  return `${PAYOUT_FAQ_BASE}, and the minimum withdrawal is \u20a6${min.toLocaleString('en-NG')}.`
}
