// Payout Queue ↔ rubies-payout contract (brandior-mobile migration 20261214090000). Static guard:
//   deno test --allow-read tests/admin-payout/payout-queue.test.ts
import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts'

const src = (await Deno.readTextFile(new URL('../../src/components/admin/PayoutApprovalPanel.jsx', import.meta.url)))
  .split('\n').filter((l) => !l.trim().startsWith('//')).join('\n')
const approve = src.slice(src.indexOf('async function handleApprove'), src.indexOf('async function handleReject'))
const reject = src.slice(src.indexOf('async function handleReject'))

Deno.test('approve sends ONLY the withdrawal request id (creator, amount and account come from the request on the server)', () => {
  const call = approve.slice(approve.indexOf('functions.invoke("rubies-payout"'), approve.indexOf('headers:'))
  assert(call.includes('body: { payout_request_id: req.id }'), call)
  for (const field of ['target_user_id', 'bankAccountNumber', 'amount:', 'bankName']) assert(!call.includes(field), `must not send ${field}`)
})

Deno.test('the browser never changes a request to processing / approved / back to pending (the server does it atomically)', () => {
  assertEquals((approve.match(/from\("payout_requests"\)/g) ?? []).length, 0)
  for (const s of ['status: "processing"', 'status: "pending"']) assert(!src.includes(s), s)
  assert(!/update\(\{\s*status: "approved"/.test(src))
})

Deno.test('reject only applies to a request that is still pending', () => {
  assert(/\.eq\("id", req\.id\)\.eq\("status", "pending"\)/.test(reject))
})

Deno.test('every refusal code from rubies-payout has an admin-readable message', () => {
  for (const code of ['payout_request_not_found', 'payout_request_not_pending', 'payout_request_already_executed', 'payout_request_in_execution',
    'minimum_withdrawal', 'verification_incomplete', 'account_not_registered', 'account_restricted', 'payout_already_in_progress', 'earnings_transfer_pending']) {
    assert(src.includes(`${code}:`), code)
  }
})

const check = src.slice(src.indexOf('async function handleCheckWithRubies'), src.indexOf('async function handleReject'))
Deno.test('Check with Rubies calls ONLY the reconciliation function, with ONLY the request id — never rubies-payout', () => {
  assert(check.includes('functions.invoke("admin-payout-request-reconcile"'), 'calls the reconciliation function')
  assert(check.includes('body: { payout_request_id: req.id }'), 'sends only the request id')
  assert(!check.includes('rubies-payout') && !check.includes('payout_requests'), 'never pays and never writes the request')
})
Deno.test('Check with Rubies is offered only for a locked request (processing, executed, no payout reference)', () => {
  assert(src.includes('const isLocked = (req) => req.status === "processing" && !!req.executed_by && !req.payout_reference;'))
  const i = src.indexOf('Check with Rubies\n'); assert(i > 0)
  assert(src.lastIndexOf('{isLocked(req) && (', i) > src.lastIndexOf('{req.status === "pending" && (', i), 'button sits inside the isLocked block')
})
Deno.test('every reconciliation outcome has a clear message (success, failure, unresolved, inconsistent, wait, concurrent)', () => {
  for (const d of ['confirmed_success', 'confirmed_failure', 'no_transfer_attempted', 'unresolved', 'inconsistent', 'too_recent', 'already_resolved', 'not_locked', 'in_progress']) assert(src.includes(`${d}:`), d)
  assert(/unresolved:.*stays locked and nothing was sent/.test(src))
})

// ── payout_outcome_unknown (rubies-payout, brandior-mobile PR #54) ─────────────────────────────────────────────
const unknownBranch = approve.slice(approve.indexOf('if (code === "payout_outcome_unknown"'), approve.indexOf('showToast?.(`Payout not made:'))
Deno.test('payout_outcome_unknown is detected before, and returns before, the "Payout not made" message', () => {
  assert(approve.includes('if (code === "payout_outcome_unknown" || noAnswer || uncertain5xx)'), 'detects the code and no-answer cases')
  assert(unknownBranch.length > 0 && approve.indexOf('payout_outcome_unknown') < approve.indexOf('Payout not made'), 'checked first')
  assert(/\n\s*return;\n\s*\}\n\s*showToast\?\.\(`Payout not made:/.test(approve), 'the unknown branch returns before the definite-failure toast')
})
Deno.test('the unknown branch never writes, never pays, never unlocks: no adminDb / rubies-payout / reconcile call', () => {
  for (const s of ['adminDb', 'functions.invoke', 'payout_requests', 'status:']) assert(!unknownBranch.includes(s), s)
})
Deno.test('while the outcome is unknown there is no Approve / Reject, and both handlers refuse', () => {
  assert(src.includes('{req.status === "pending" && !outcomeUnknown[req.id] && ('), 'actions hidden')
  assert(/async function handleApprove\(req\) \{\n\s*if \(outcomeUnknown\[req\.id\]\) return;/.test(src), 'approve refuses')
  assert(/async function handleReject\(req\) \{\n\s*if \(outcomeUnknown\[req\.id\]\)/.test(src), 'reject refuses')
})
Deno.test('the unknown message says: outcome unknown, request stays locked, use Check with Rubies — never "not made"', () => {
  const msg = src.slice(src.indexOf('const OUTCOME_UNKNOWN_TEXT'), src.indexOf('async function handleApprove'))
  assert(/Payout outcome unknown/.test(msg) && /stays " *\+?\s*"?locked/.test(msg.replace(/\n\s*/g, ' ')) && /Check with Rubies/.test(msg), msg)
  assert(!/not made|failed/i.test(msg), 'no definite-failure wording')
})
Deno.test('the unknown state ends only from the server: approved / rejected rows, or a definitive Check with Rubies decision', () => {
  assert(src.includes('if (f && (r.status === "approved" || r.status === "rejected" || (f.kind === "no_answer" && r.status !== "processing"))) delete next[r.id];'))
  assert(check.includes('["confirmed_success", "confirmed_failure", "no_transfer_attempted", "already_resolved"].includes(decision)'))
})
Deno.test('every pre-transfer 5xx refusal of rubies-payout (PR #54) is listed as definite; the uncertain ones are not', () => {
  const set = src.slice(src.indexOf('const DEFINITE_5XX'), src.indexOf(']);', src.indexOf('const DEFINITE_5XX')))
  for (const m of ['earnings_transfer_pending', 'Internal error', 'Could not confirm verification status. Please try again.',
    'Could not read wallet balance. Please try again.', 'Could not verify bank account. Please try again.',
    'Could not prepare earnings for withdrawal. Please try again.', 'Could not load the withdrawal request. Please try again.']) assert(set.includes(`"${m}"`), m)
  for (const m of ['payout_outcome_unknown', 'Could not process this payout right now']) assert(!set.includes(m), `${m} must stay uncertain`)
})
