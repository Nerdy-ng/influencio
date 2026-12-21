// Open items that must be finished before an account is closed (Terms 14.1).
// Pure: takes the rows the admin panel read and counts them, so the rules can be tested with node.

// Collab statuses that are not finished (collabs_status_check minus completed / cancelled).
export const OPEN_COLLAB_STATUSES = ['pending', 'in_progress', 'delivered', 'revision_requested', 'cancellation_requested', 'disputed']
// Payment states where money is still moving, whatever the collab status says.
export const MOVING_PAYMENT_STATUSES = ['releasing', 'refunding', 'verification_required']
// A dispute is open until it is resolved or closed (same rule as the dispute functions).
export const CLOSED_DISPUTE_STATUSES = ['resolved', 'closed']
// Withdrawal requests waiting for review or being paid.
export const OPEN_PAYOUT_REQUEST_STATUSES = ['pending', 'processing']
// A bank transfer whose outcome the bank has not confirmed yet.
export const OPEN_PAYOUT_TRANSFER_STATUSES = ['pending']

const rows = (v) => (Array.isArray(v) ? v.filter(r => r && typeof r === 'object') : [])
const uniqueIds = (list) => {
  const seen = new Set()
  return list.filter(r => {
    const id = r.id ?? JSON.stringify(r)
    if (seen.has(id)) return false
    seen.add(id)
    return true
  })
}

export function isOpenCollab(c) {
  return !!c && (OPEN_COLLAB_STATUSES.includes(c.status) || MOVING_PAYMENT_STATUSES.includes(c.payment_status))
}

export function isOpenDispute(d) {
  return !!d && !CLOSED_DISPUTE_STATUSES.includes(d.status)
}

// input: { collabs, disputes, payoutRequests, payoutTransfers, withdrawalChecks }
//   collabs          rows { id, status, payment_status } where the member is the brand or the creator
//   disputes         rows { id, status } where the member is the brand or the creator
//   payoutRequests   rows { id, status } from payout_requests for the member
//   payoutTransfers  rows { id, status } from rubies_transactions type 'payout' for the member
//   withdrawalChecks rows { id, expires_at } from creator_withdrawal_requests for the member
// → { collabs, disputes, withdrawals, withdrawalChecks, total }
//   withdrawals = open payout requests + transfers not yet confirmed (a transfer linked to a request is
//   counted once: it is the same withdrawal). withdrawalChecks (a withdrawal verification started in
//   the last 7 days) is shown as a note and not counted in total.
export function countOpenItems(input = {}, now = Date.now()) {
  const collabs = uniqueIds(rows(input.collabs)).filter(isOpenCollab).length
  const disputes = uniqueIds(rows(input.disputes)).filter(isOpenDispute).length

  const requests = uniqueIds(rows(input.payoutRequests)).filter(r => OPEN_PAYOUT_REQUEST_STATUSES.includes(r.status))
  const requestIds = new Set(requests.map(r => String(r.id)))
  const transfers = uniqueIds(rows(input.payoutTransfers))
    .filter(t => OPEN_PAYOUT_TRANSFER_STATUSES.includes(t.status))
    .filter(t => {
      const m = /^payout_request:(.+)$/.exec(String(t.note ?? ''))
      return !(m && requestIds.has(m[1]))
    })
  const withdrawals = requests.length + transfers.length

  const nowMs = typeof now === 'number' ? now : new Date(now).getTime()
  const withdrawalChecks = uniqueIds(rows(input.withdrawalChecks))
    .filter(w => { const t = new Date(w.expires_at).getTime(); return Number.isFinite(t) && t > nowMs }).length

  return { collabs, disputes, withdrawals, withdrawalChecks, total: collabs + disputes + withdrawals }
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`

function joinParts(parts) {
  if (parts.length <= 1) return parts.join('')
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
}

// "This member has 2 open collabs, 1 open dispute and 1 withdrawal in progress." ('' when nothing is open)
export function openItemsSentence(counts) {
  if (!counts) return ''
  const parts = []
  if (counts.collabs > 0) parts.push(plural(counts.collabs, 'open collab', 'open collabs'))
  if (counts.disputes > 0) parts.push(plural(counts.disputes, 'open dispute', 'open disputes'))
  if (counts.withdrawals > 0) parts.push(`${plural(counts.withdrawals, 'withdrawal', 'withdrawals')} in progress`)
  return parts.length ? `This member has ${joinParts(parts)}.` : ''
}

export const TERMS_14_1_NOTE = "Terms 14.1: we can't close an account while these are open."
export const OPEN_ITEMS_CHECK_FAILED = "Couldn't check open items. This member may have collabs, disputes or withdrawals still open."
