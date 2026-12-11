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
