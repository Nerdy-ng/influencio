// Pure view logic for the creator earnings dashboards (no network, no framework imports) so the
// same rules can be tested against real server summaries. Server rules: creator_earnings_summary.
//
//   wip       : Rubies confirmed the brand payment and the collaboration is active (incl. delivered,
//               under revision or disputed — not yet approved); funds stay in Rubies escrow
//   in-review : work completed and approved/released by the brand; the mandatory 7-day hold starts on
//               entry into In Review (never reset), or the creator still awaits BVN / NIN / IdentifyOrg
//   available : hold elapsed AND all three verifications complete (withdrawal still needs a request
//               and admin approval; nothing is transferred automatically)
//   withdrawn : ONLY payouts Rubies confirmed (status 'completed'). Pending and failed payouts never count.
// Unaccepted hire requests are not earnings; they stay in the hire-request inbox.

const fmt = (d) => (d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '')

// Card amounts. Withdrawn comes from the server total (completed payouts only).
export function earningsCards(summary) {
  const n = (v) => Number(v ?? 0) || 0
  const wip = n(summary?.wip)
  const inReview = n(summary?.in_review)
  const available = n(summary?.available)
  const withdrawn = n(summary?.withdrawn)
  return {
    // Transactions page: Work in Progress / In Review / Available / Withdrawn
    transactionsPage: { wip, inReview, available, withdrawn },
    // Creator dashboard: Locked Earnings / Available / Withdrawn
    dashboard: { locked: wip + inReview, available, withdrawn },
  }
}

// Rows for the transaction list. Payout rows are included ONLY when Rubies confirmed them.
export function buildEarningsRows({ summary, collabs = [], payouts = [] }) {
  const byId = new Map(collabs.map((c) => [c.id, c]))
  const earningRows = (summary?.items || []).map((it, i) => {
    const c = byId.get(it.collab_id)
    const brandName = c?.brand?.company_name || c?.brand?.full_name || 'Brand'
    const desc = c?.content_type ? `${c.content_type} — ${brandName}` : `Collab — ${brandName}`
    const short = String(it.collab_id).replace(/-/g, '').slice(-6).toUpperCase()
    return {
      id: `C-${short}-${i}`,
      date: c ? fmt(c.created_at) : '',
      type: 'credit',
      desc,
      amount: Number(it.amount) || 0,
      status: it.bucket === 'available' ? 'available' : it.bucket === 'wip' ? 'wip' : 'in-review',
      availableAt: it.available_at,
    }
  })
  const payoutRows = payouts
    .filter((p) => p.status === 'completed')
    .map((p) => ({
      id: 'payout-' + p.id,
      desc: `Withdrawal to ${p.destination || 'Bank'}`,
      amount: Number(p.amount) || 0,
      date: fmt(p.created_at),
      status: 'withdrawn',
      type: 'debit',
    }))
  return [...earningRows, ...payoutRows].sort((a, b) => new Date(b.date) - new Date(a.date))
}
