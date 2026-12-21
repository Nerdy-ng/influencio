// node --test src/lib/disputes.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  DISPUTABLE_STATUSES, canRaiseDispute, disputeOptions, hasOpenDispute, collabLabel,
  disputeErrorMessage, statementErrorMessage,
} from './disputes.js'

test('only the statuses the server accepts allow a dispute', () => {
  assert.deepEqual(DISPUTABLE_STATUSES, ['in_progress', 'revision_requested', 'delivered'])
  for (const s of ['in_progress', 'revision_requested', 'delivered']) assert.equal(canRaiseDispute(s), true)
  for (const s of ['pending', 'disputed', 'completed', 'cancelled', 'refunded', 'releasing', 'cancellation_requested', null, undefined, ''])
    assert.equal(canRaiseDispute(s), false, String(s))
})

test('options: disputable only, newest first, linked collab first', () => {
  const rows = [
    { id: 'a', status: 'completed', created_at: '2026-12-01' },
    { id: 'b', status: 'in_progress', created_at: '2026-12-02' },
    { id: 'c', status: 'delivered', created_at: '2026-12-05' },
    { id: 'd', status: 'disputed', created_at: '2026-12-06' },
    { id: 'e', status: 'revision_requested', created_at: '2026-12-03' },
  ]
  assert.deepEqual(disputeOptions(rows, null).map(c => c.id), ['c', 'e', 'b'])
  assert.deepEqual(disputeOptions(rows, 'b').map(c => c.id), ['b', 'c', 'e'])
  assert.deepEqual(disputeOptions(rows, 'a').map(c => c.id), ['c', 'e', 'b'])   // linked collab finished: not offered
  assert.deepEqual(disputeOptions(rows, 'd').map(c => c.id), ['c', 'e', 'b'])   // linked collab already disputed
  assert.deepEqual(disputeOptions(null, 'b'), [])
  assert.deepEqual(disputeOptions([null, { id: 'x', status: 'pending' }], null), [])
})

test('open dispute note', () => {
  assert.equal(hasOpenDispute([{ status: 'disputed' }]), true)
  assert.equal(hasOpenDispute([{ status: 'delivered' }]), false)
  assert.equal(hasOpenDispute(undefined), false)
})

test('collab label', () => {
  const l = collabLabel({ brief: { productName: 'Glow serum' }, status: 'delivered', created_at: '2026-12-05T10:00:00Z' })
  assert.match(l, /^Glow serum · Delivered · 5 Dec 2026$/)
  assert.match(collabLabel({ content_type: 'Reel', status: 'in_progress' }), /^Reel · In progress$/)
  assert.equal(collabLabel({ status: 'revision_requested' }), 'Collab · Revision requested')
  assert.equal(collabLabel(null), '')
})

test('server refusals become plain English', () => {
  assert.match(disputeErrorMessage({ error: 'already_disputed' }, 409), /already has an open dispute/)
  assert.match(disputeErrorMessage({ error: 'invalid_status', hint: "collab status 'completed' cannot enter disputed" }, 422), /only be raised while/)
  assert.match(disputeErrorMessage({ error: 'not_a_party' }, 403), /Only the brand or the creator/)
  assert.match(disputeErrorMessage({ error: 'collab_not_found' }, 404), /couldn't find/)
  assert.match(disputeErrorMessage({ error: 'Unauthorized' }, 401), /sign in again/)
  assert.match(disputeErrorMessage({}, 401), /sign in again/)
  assert.match(disputeErrorMessage({ error: 'reason must be 2000 characters or fewer' }, 400), /2,000 characters/)
  assert.match(disputeErrorMessage({ error: 'reason_too_long' }, 422), /2,000 characters/)
  assert.match(disputeErrorMessage({ error: 'reason required' }, 400), /describe the issue/)
  // Unknown / internal errors never show raw server text.
  const raw = disputeErrorMessage({ error: 'dispute_failed', message: 'permission denied for table x' }, 500)
  assert.doesNotMatch(raw, /permission denied/)
  assert.match(raw, /try again/)
  assert.match(disputeErrorMessage(null, undefined), /try again/)
})

test('statement refusals', () => {
  assert.match(statementErrorMessage({ error: 'dispute_already_resolved' }), /already resolved/)
  assert.match(statementErrorMessage({ error: 'statement must be 2000 characters or fewer' }), /2,000/)
  assert.match(statementErrorMessage({ error: 'statement_update_failed' }), /support@brandior\.africa/)
  assert.match(statementErrorMessage(null), /couldn't be saved/)
})
