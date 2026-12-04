// Pure view logic for the admin Payment Infrastructure section (no network, no React) so the rules can be
// unit-tested. The server is authoritative; these helpers only mirror its rules for display:
//   * held creator earnings (rubies_transactions type 'escrow_release') enter In Review at review_entered_at;
//     the hold ends at available_at = review_entered_at + 7 days (never reset by ordinary processes);
//   * an earning is Available only when the hold has elapsed AND the creator has all three verification
//     stages (Rubies BVN, Rubies NIN, IdentifyOrg) verified, unrevoked and unexpired
//     (same rule as creator_payout_eligible()).

export const HOLD_DAYS = 7
export const STAGES = ['rubies_bvn', 'rubies_nin', 'identifyorg']
export const STAGE_LABEL = { rubies_bvn: 'BVN', rubies_nin: 'NIN', identifyorg: 'IdentifyOrg' }
export const REASON_MIN = 10
export const REASON_MAX = 1000
const DAY = 86400000

const t = (d) => (d ? new Date(d).getTime() : NaN)

/** Verification summary per user from creator_verifications rows. */
export function verificationByUser(rows, now = Date.now()) {
  const out = {}
  for (const r of rows || []) {
    const u = (out[r.user_id] ||= { stages: {}, complete: false })
    const valid = r.status === 'verified' && !r.revoked_at && r.expires_at && t(r.expires_at) > now
    u.stages[r.stage] = valid ? 'verified' : r.revoked_at ? 'revoked' : (r.status === 'verified' && r.expires_at && t(r.expires_at) <= now) ? 'expired' : (r.status || 'pending')
  }
  for (const u of Object.values(out)) u.complete = STAGES.every(s => u.stages[s] === 'verified')
  return out
}

/** Hold position of one held earning. */
export function holdState(row, now = Date.now()) {
  const end = t(row.available_at)
  const entered = t(row.review_entered_at) || (Number.isFinite(end) ? end - HOLD_DAYS * DAY : NaN)
  const msLeft = Number.isFinite(end) ? Math.max(0, end - now) : null
  return {
    enteredAt: Number.isFinite(entered) ? new Date(entered).toISOString() : null,
    endsAt: Number.isFinite(end) ? new Date(end).toISOString() : null,
    elapsed: msLeft === 0,
    msLeft,
    daysLeft: msLeft === null ? null : Math.ceil(msLeft / DAY),
    consistent: Number.isFinite(end) && Number.isFinite(entered) && end - entered === HOLD_DAYS * DAY,
  }
}

/**
 * Earnings Review rows: one per held earning (status 'held' or 'claiming').
 * category: 'in-review' (hold running) | 'awaiting-verification' (hold over, stages missing)
 *         | 'available' (hold over + verified) | 'claiming' (withdrawal claim in flight)
 */
export function earningsReviewRows(held, verifications, profilesById = {}, now = Date.now()) {
  const ver = verificationByUser(verifications, now)
  return (held || []).filter(r => r.type === 'escrow_release' && (r.status === 'held' || r.status === 'claiming')).map(r => {
    const h = holdState(r, now)
    const v = ver[r.user_id] || { stages: {}, complete: false }
    const category = r.status === 'claiming' ? 'claiming' : !h.elapsed ? 'in-review' : v.complete ? 'available' : 'awaiting-verification'
    const p = profilesById[r.user_id] || {}
    return {
      id: r.id, reference: r.reference, collabId: r.collab_id, userId: r.user_id, amount: Number(r.amount || 0),
      status: r.status, category, ...h, verification: v,
      creatorName: p.full_name || p.handle || 'Creator', adjustable: r.status === 'held',
    }
  }).sort((a, b) => (t(a.endsAt) || 0) - (t(b.endsAt) || 0))
}

/** Overview totals from the ledger, payout requests and the latest reconciliation run. */
export function overviewTotals({ funded = [], held = [], verifications = [], payouts = [], requests = [], recon = null, now = Date.now() }) {
  const rows = earningsReviewRows(held, verifications, {}, now)
  const sum = (xs) => xs.reduce((a, x) => a + Number(x.amount || 0), 0)
  const by = (c) => rows.filter(r => r.category === c)
  const pendingReq = (requests || []).filter(r => r.status === 'pending')
  const failed7d = (payouts || []).filter(p => p.status === 'failed' && now - t(p.created_at) <= 7 * DAY)
  const stuckClaims = rows.filter(r => r.category === 'claiming')
  return {
    wip: sum(funded.map(c => ({ amount: c.creator_payout }))),
    wipCount: funded.length,
    inReview: sum(by('in-review')), inReviewCount: by('in-review').length,
    awaitingVerification: sum(by('awaiting-verification')), awaitingVerificationCount: by('awaiting-verification').length,
    available: sum(by('available')), availableCount: by('available').length,
    claiming: sum(stuckClaims), claimingCount: stuckClaims.length,
    payoutsProcessing: sum((payouts || []).filter(p => p.status === 'pending')),
    payoutsCompleted: sum((payouts || []).filter(p => p.status === 'completed')),
    failedPayouts7d: failed7d.length,
    pendingRequests: pendingReq.length, pendingRequestsAmount: sum(pendingReq),
    recon: reconStatus(recon, now),
    inconsistentHolds: rows.filter(r => !r.consistent).length,
  }
}

/** Latest reconciliation run → ok | shortfall | error | stale (no run in 26h) | none. */
export function reconStatus(run, now = Date.now()) {
  if (!run) return { state: 'none' }
  const age = now - t(run.run_at)
  if (run.error) return { state: 'error', run, age }
  if (Number(run.shortfall || 0) > 0 || run.ok === false) return { state: 'shortfall', run, age }
  if (age > 26 * 3600000) return { state: 'stale', run, age }
  return { state: 'ok', run, age }
}

/** Alerts for the overview. */
export function overviewAlerts(totals, { requests = [], now = Date.now() } = {}) {
  const a = []
  if (totals.recon.state === 'shortfall') a.push({ level: 'critical', text: `Escrow reconciliation shortfall of ₦${Number(totals.recon.run.shortfall).toLocaleString()}` })
  if (totals.recon.state === 'error') a.push({ level: 'critical', text: 'Last escrow reconciliation run failed' })
  if (totals.recon.state === 'stale' || totals.recon.state === 'none') a.push({ level: 'warning', text: 'No escrow reconciliation in the last 26 hours' })
  if (totals.claimingCount) a.push({ level: 'warning', text: `${totals.claimingCount} withdrawal claim(s) in flight (recovery job resolves stuck claims)` })
  if (totals.failedPayouts7d) a.push({ level: 'warning', text: `${totals.failedPayouts7d} payout(s) failed in the last 7 days` })
  const old = (requests || []).filter(r => r.status === 'pending' && now - t(r.created_at) > 2 * DAY).length
  if (old) a.push({ level: 'warning', text: `${old} withdrawal request(s) waiting more than 48 hours for approval` })
  if (totals.inconsistentHolds) a.push({ level: 'critical', text: `${totals.inconsistentHolds} held earning(s) where hold end ≠ entry + 7 days` })
  return a
}

/** Transactions filter (type, status, free text over reference / collab / user / destination). */
export function filterTransactions(rows, { type = 'all', status = 'all', q = '' } = {}) {
  const needle = q.trim().toLowerCase()
  return (rows || []).filter(r => (type === 'all' || r.type === type) && (status === 'all' || r.status === status)
    && (!needle || [r.reference, r.collab_id, r.user_id, r.destination, r.id].some(v => String(v || '').toLowerCase().includes(needle))))
}

/**
 * Client-side pre-check of a review-date adjustment (the server re-validates and is authoritative).
 * Returns { ok, errors[], newEndsAt }.
 */
export function validateAdjustment({ row, newEntry, reason, now = Date.now() }) {
  const errors = []
  const when = t(newEntry)
  const why = String(reason || '').trim()
  if (!row || row.status !== 'held') errors.push('Only held earnings can be re-dated.')
  if (!Number.isFinite(when)) errors.push('Choose a valid date and time.')
  else {
    if (when > now) errors.push('The In Review entry date cannot be in the future.')
    if (row && Number.isFinite(t(row.enteredAt)) && when === t(row.enteredAt)) errors.push('The new date is the same as the current one.')
  }
  if (why.length < REASON_MIN) errors.push(`A reason of at least ${REASON_MIN} characters is required.`)
  if (why.length > REASON_MAX) errors.push(`The reason must be at most ${REASON_MAX} characters.`)
  return { ok: errors.length === 0, errors, newEndsAt: Number.isFinite(when) ? new Date(when + HOLD_DAYS * DAY).toISOString() : null }
}

/** Payment-related admin audit entries (generic admin_audit_log). */
const PAYMENT_TARGETS = new Set(['rubies_transactions', 'rubies_transaction', 'payout_requests', 'payout_request', 'creator_verifications',
  'escrow_reconciliation_runs', 'wallet_topups', 'payout_account_registrations', 'collab', 'collabs', 'disputes', 'dispute'])
export function isPaymentAudit(e) {
  return PAYMENT_TARGETS.has(e?.target_type) || /payout|escrow|earning|refund|wallet|withdraw|verification|review_date/i.test(e?.action || '')
}
