// node --test src/lib/openItems.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { countOpenItems, openItemsSentence, isOpenCollab, isOpenDispute, OPEN_COLLAB_STATUSES } from './openItems.js'

const NOW = Date.parse('2026-12-21T12:00:00Z')

test('collabs: unfinished statuses count; finished ones only while money is moving', () => {
  for (const s of ['pending', 'in_progress', 'delivered', 'revision_requested', 'cancellation_requested', 'disputed'])
    assert.equal(isOpenCollab({ status: s, payment_status: 'paid' }), true, s)
  for (const s of ['completed', 'cancelled'])
    assert.equal(isOpenCollab({ status: s, payment_status: s === 'completed' ? 'released' : 'refunded' }), false, s)
  assert.equal(isOpenCollab({ status: 'completed', payment_status: 'releasing' }), true)
  assert.equal(isOpenCollab({ status: 'cancelled', payment_status: 'refunding' }), true)
  assert.equal(isOpenCollab({ status: 'completed', payment_status: 'verification_required' }), true)
  assert.equal(isOpenCollab(null), false)
  assert.deepEqual(OPEN_COLLAB_STATUSES, ['pending', 'in_progress', 'delivered', 'revision_requested', 'cancellation_requested', 'disputed'])
})

test('disputes: open until resolved or closed', () => {
  for (const s of ['open', 'reviewing', 'investigating', 'escalated', null]) assert.equal(isOpenDispute({ status: s }), true, String(s))
  for (const s of ['resolved', 'closed']) assert.equal(isOpenDispute({ status: s }), false, s)
})

test('the example from the brief', () => {
  const counts = countOpenItems({
    collabs: [
      { id: 'c1', status: 'in_progress', payment_status: 'paid' },
      { id: 'c2', status: 'delivered', payment_status: 'paid' },
      { id: 'c3', status: 'completed', payment_status: 'released' },
      { id: 'c1', status: 'in_progress', payment_status: 'paid' },          // same collab twice (brand + creator query)
    ],
    disputes: [{ id: 'd1', status: 'open' }, { id: 'd2', status: 'resolved' }],
    payoutRequests: [{ id: 'p1', status: 'pending' }, { id: 'p2', status: 'approved' }, { id: 'p3', status: 'rejected' }],
    payoutTransfers: [],
    withdrawalChecks: [],
  }, NOW)
  assert.deepEqual(counts, { collabs: 2, disputes: 1, withdrawals: 1, withdrawalChecks: 0, total: 4 })
  assert.equal(openItemsSentence(counts), 'This member has 2 open collabs, 1 open dispute and 1 withdrawal in progress.')
})

test('withdrawals: open requests + unconfirmed transfers, linked transfer counted once', () => {
  const counts = countOpenItems({
    payoutRequests: [{ id: 'r1', status: 'processing' }, { id: 'r2', status: 'approved' }],
    payoutTransfers: [
      { id: 't1', status: 'pending', note: 'payout_request:r1' },   // same withdrawal as r1
      { id: 't2', status: 'pending', note: 'payout_request:r2' },   // r2 approved, bank not confirmed yet
      { id: 't3', status: 'completed', note: 'payout_request:r9' },
      { id: 't4', status: 'failed' },
    ],
  }, NOW)
  assert.equal(counts.withdrawals, 2)
  assert.equal(counts.total, 2)
  assert.equal(openItemsSentence(counts), 'This member has 2 withdrawals in progress.')
})

test('withdrawal checks: only unexpired, shown separately and not in total', () => {
  const counts = countOpenItems({
    withdrawalChecks: [
      { id: 'w1', expires_at: '2026-12-25T00:00:00Z' },
      { id: 'w2', expires_at: '2026-12-01T00:00:00Z' },
      { id: 'w3', expires_at: null },
    ],
  }, NOW)
  assert.deepEqual(counts, { collabs: 0, disputes: 0, withdrawals: 0, withdrawalChecks: 1, total: 0 })
  assert.equal(openItemsSentence(counts), '')
})

test('nothing open / bad input', () => {
  assert.deepEqual(countOpenItems({}, NOW), { collabs: 0, disputes: 0, withdrawals: 0, withdrawalChecks: 0, total: 0 })
  assert.deepEqual(countOpenItems({ collabs: null, disputes: 'x', payoutRequests: [null] }, NOW).total, 0)
  assert.equal(openItemsSentence(null), '')
})

test('sentence wording', () => {
  assert.equal(openItemsSentence({ collabs: 1, disputes: 0, withdrawals: 0 }), 'This member has 1 open collab.')
  assert.equal(openItemsSentence({ collabs: 0, disputes: 2, withdrawals: 0 }), 'This member has 2 open disputes.')
  assert.equal(openItemsSentence({ collabs: 3, disputes: 0, withdrawals: 1 }), 'This member has 3 open collabs and 1 withdrawal in progress.')
})
