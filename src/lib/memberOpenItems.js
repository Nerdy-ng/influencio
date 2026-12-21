// Reads a member's open items for the admin "Delete account" confirm (Terms 14.1). Read-only, through admin-db.
// Counting rules live in openItems.js (node-tested).
import { adminDb } from './adminDb'
import { countOpenItems, OPEN_COLLAB_STATUSES, MOVING_PAYMENT_STATUSES, OPEN_PAYOUT_TRANSFER_STATUSES } from './openItems'

const LIMIT = 1000

// → { ok: true, counts } or { ok: false } when any read fails (the caller says "Couldn't check open items").
export async function checkMemberOpenItems(userId) {
  if (!/^[0-9a-f-]{36}$/i.test(String(userId || ''))) return { ok: false }
  const collabFilter = `status.in.(${OPEN_COLLAB_STATUSES.join(',')}),payment_status.in.(${MOVING_PAYMENT_STATUSES.join(',')})`
  try {
    const results = await Promise.all([
      adminDb.from('collabs').select('id, status, payment_status').eq('brand_id', userId).or(collabFilter).limit(LIMIT),
      adminDb.from('collabs').select('id, status, payment_status').eq('creator_id', userId).or(collabFilter).limit(LIMIT),
      adminDb.from('disputes').select('id, status').eq('brand_id', userId).limit(LIMIT),
      adminDb.from('disputes').select('id, status').eq('creator_id', userId).limit(LIMIT),
      adminDb.from('payout_requests').select('id, status').eq('user_id', userId).limit(LIMIT),
      adminDb.from('rubies_transactions').select('id, status, note').eq('user_id', userId).eq('type', 'payout')
        .in('status', OPEN_PAYOUT_TRANSFER_STATUSES).limit(LIMIT),
      adminDb.from('creator_withdrawal_requests').select('id, expires_at').eq('creator_id', userId)
        .gt('expires_at', new Date().toISOString()).limit(LIMIT),
    ])
    if (results.some(r => !r || r.error || !Array.isArray(r.data))) return { ok: false }
    const [cb, cc, db, dc, pr, pt, wc] = results.map(r => r.data)
    return {
      ok: true,
      counts: countOpenItems({
        collabs: [...cb, ...cc],
        disputes: [...db, ...dc],
        payoutRequests: pr,
        payoutTransfers: pt,
        withdrawalChecks: wc,
      }),
    }
  } catch {
    return { ok: false }
  }
}
