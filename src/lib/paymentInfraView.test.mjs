// Unit tests for the Payment Infrastructure view logic. Run: node --test src/lib/paymentInfraView.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { verificationByUser, holdState, earningsReviewRows, overviewTotals, overviewAlerts, reconStatus,
  filterTransactions, validateAdjustment, isPaymentAudit } from './paymentInfraView.js'

const NOW = Date.parse('2026-12-10T12:00:00Z')
const DAY = 86400000
const iso = (ms) => new Date(ms).toISOString()
const future = iso(NOW + 300 * DAY)
const verified = (u) => ['rubies_bvn', 'rubies_nin', 'identifyorg'].map(stage => ({ user_id: u, stage, status: 'verified', expires_at: future }))
const held = (id, u, enteredDaysAgo, amount, status = 'held') => ({ id, type: 'escrow_release', user_id: u, amount, status, reference: `BRD-REL-${id}`,
  review_entered_at: iso(NOW - enteredDaysAgo * DAY), available_at: iso(NOW - enteredDaysAgo * DAY + 7 * DAY) })

test('verification: all three stages verified, unrevoked, unexpired → complete', () => {
  const v = verificationByUser([...verified('a'), ...verified('b').map(r => r.stage === 'rubies_nin' ? { ...r, revoked_at: iso(NOW) } : r),
    ...verified('c').map(r => r.stage === 'identifyorg' ? { ...r, expires_at: iso(NOW - DAY) } : r), { user_id: 'd', stage: 'rubies_bvn', status: 'verified', expires_at: future }], NOW)
  assert.equal(v.a.complete, true)
  assert.equal(v.b.complete, false); assert.equal(v.b.stages.rubies_nin, 'revoked')
  assert.equal(v.c.complete, false); assert.equal(v.c.stages.identifyorg, 'expired')
  assert.equal(v.d.complete, false)
})

test('hold: ends exactly 7 days after entry; countdown; consistency flag', () => {
  const h = holdState(held('x', 'a', 3, 1000), NOW)
  assert.equal(h.elapsed, false); assert.equal(h.daysLeft, 4); assert.equal(h.consistent, true)
  assert.equal(holdState(held('y', 'a', 7, 1000), NOW).elapsed, true)
  assert.equal(holdState({ ...held('z', 'a', 3, 1000), available_at: iso(NOW + DAY) }, NOW).consistent, false)
})

test('earnings review categories: early verification still waits; late verification → available once hold is over', () => {
  const rows = earningsReviewRows([held('r1', 'a', 2, 100), held('r2', 'a', 8, 200), held('r3', 'n', 9, 300), held('r4', 'a', 9, 400, 'claiming'),
    { ...held('r5', 'a', 9, 500), status: 'completed' }], verified('a'), {}, NOW)
  const cat = Object.fromEntries(rows.map(r => [r.id, r.category]))
  assert.deepEqual(cat, { r1: 'in-review', r2: 'available', r3: 'awaiting-verification', r4: 'claiming' })
  assert.equal(rows.find(r => r.id === 'r4').adjustable, false)
  assert.equal(rows.find(r => r.id === 'r1').adjustable, true)
})

test('overview totals and alerts', () => {
  const totals = overviewTotals({
    funded: [{ creator_payout: 18000 }, { creator_payout: 9000 }],
    held: [held('r1', 'a', 2, 100), held('r2', 'a', 8, 200), held('r3', 'n', 9, 300), held('r4', 'a', 9, 400, 'claiming')],
    verifications: verified('a'),
    payouts: [{ amount: 5000, status: 'pending', created_at: iso(NOW) }, { amount: 7000, status: 'completed', created_at: iso(NOW) }, { amount: 9000, status: 'failed', created_at: iso(NOW - DAY) }],
    requests: [{ amount: 6000, status: 'pending', created_at: iso(NOW - 3 * DAY) }, { amount: 8000, status: 'approved', created_at: iso(NOW) }],
    recon: { run_at: iso(NOW - 3600000), shortfall: 0, ok: true }, now: NOW,
  })
  assert.equal(totals.wip, 27000); assert.equal(totals.inReview, 100); assert.equal(totals.available, 200)
  assert.equal(totals.awaitingVerification, 300); assert.equal(totals.claiming, 400)
  assert.equal(totals.payoutsProcessing, 5000); assert.equal(totals.payoutsCompleted, 7000); assert.equal(totals.failedPayouts7d, 1)
  assert.equal(totals.pendingRequests, 1); assert.equal(totals.pendingRequestsAmount, 6000); assert.equal(totals.recon.state, 'ok')
  const alerts = overviewAlerts(totals, { requests: [{ status: 'pending', created_at: iso(NOW - 3 * DAY) }], now: NOW }).map(a => a.text)
  assert.ok(alerts.some(a => /claim/.test(a))); assert.ok(alerts.some(a => /failed/.test(a))); assert.ok(alerts.some(a => /48 hours/.test(a)))
})

test('reconciliation status', () => {
  assert.equal(reconStatus(null, NOW).state, 'none')
  assert.equal(reconStatus({ run_at: iso(NOW - 3600000), shortfall: 500, ok: false }, NOW).state, 'shortfall')
  assert.equal(reconStatus({ run_at: iso(NOW - 3600000), error: 'rubies down' }, NOW).state, 'error')
  assert.equal(reconStatus({ run_at: iso(NOW - 30 * 3600000), shortfall: 0, ok: true }, NOW).state, 'stale')
})

test('transaction filter by type, status and text', () => {
  const rows = [{ id: '1', type: 'payout', status: 'failed', reference: 'BRD-PO-1' }, { id: '2', type: 'escrow_release', status: 'held', reference: 'BRD-REL-abc' }]
  assert.deepEqual(filterTransactions(rows, { type: 'payout' }).map(r => r.id), ['1'])
  assert.deepEqual(filterTransactions(rows, { status: 'held' }).map(r => r.id), ['2'])
  assert.deepEqual(filterTransactions(rows, { q: 'rel-ABC' }).map(r => r.id), ['2'])
})

test('adjustment pre-check: reason required, no future date, must differ, only held', () => {
  const row = earningsReviewRows([held('r1', 'a', 2, 100)], verified('a'), {}, NOW)[0]
  assert.equal(validateAdjustment({ row, newEntry: iso(NOW - 5 * DAY), reason: 'Approval was on the 5th', now: NOW }).ok, true)
  assert.equal(validateAdjustment({ row, newEntry: iso(NOW - 5 * DAY), reason: 'Approval was on the 5th', now: NOW }).newEndsAt, iso(NOW + 2 * DAY))
  assert.equal(validateAdjustment({ row, newEntry: iso(NOW - 5 * DAY), reason: 'short', now: NOW }).ok, false)
  assert.equal(validateAdjustment({ row, newEntry: iso(NOW + DAY), reason: 'Approval was on the 5th', now: NOW }).ok, false)
  assert.equal(validateAdjustment({ row, newEntry: row.enteredAt, reason: 'Approval was on the 5th', now: NOW }).ok, false)
  assert.equal(validateAdjustment({ row: { ...row, status: 'claiming' }, newEntry: iso(NOW - 5 * DAY), reason: 'Approval was on the 5th', now: NOW }).ok, false)
})

test('payment audit filter', () => {
  assert.equal(isPaymentAudit({ action: 'earnings_review_date_adjusted', target_type: 'rubies_transactions' }), true)
  assert.equal(isPaymentAudit({ action: 'payout_mark_failed', target_type: 'rubies_transaction' }), true)
  assert.equal(isPaymentAudit({ action: 'db_update', target_type: 'cms_pages' }), false)
})
