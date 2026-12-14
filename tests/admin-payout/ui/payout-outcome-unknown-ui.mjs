// Payout Queue: an UNKNOWN payout outcome is never shown as a failure and offers no way to pay again.
// Browser test of the real PayoutApprovalPanel (tests/admin-payout/ui/harness.html), every backend call mocked.
// rubies-payout answers follow brandior-mobile PR #54:
//   503 { error: "payout_outcome_unknown", payout_request_id, reference, hint }   outcome unknown, request LOCKED
//   400 { error: "Could not process this payout right now. Please try again later.", code: "51" }   definite decline
// Start the dev server with a fake Supabase host:
//   VITE_SUPABASE_URL=https://mock-supabase.invalid VITE_SUPABASE_ANON_KEY=mock vite --port 5221 --strictPort --host 127.0.0.1
//   CHROME_EXE=<Chrome for Testing> [PORT=5221] node tests/admin-payout/ui/payout-outcome-unknown-ui.mjs   (needs playwright-core)
// Anything aimed at a real Supabase / Brandior host fails the run. No payout can be made.
import { chromium } from 'playwright-core'

const APP = `http://127.0.0.1:${process.env.PORT || 5221}/tests/admin-payout/ui/harness.html`
const MOCK = 'https://mock-supabase.invalid'
const results = []; let failed = 0
const check = (label, ok, detail = '') => { results.push(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ' — ' + detail : ''}`); if (!ok) failed++ }

const ID = '11111111-0000-4000-8000-0000000000a1'
const PENDING = { id: ID, user_id: 'u1', creator_name: 'Pending Creator', creator_handle: 'pc', amount: 6000, bank_name: 'GT Bank', account_number: '0123456789',
  account_name: 'PENDING CREATOR', status: 'pending', executed_by: null, payout_reference: null, reviewed_by: null, reviewed_at: null,
  created_at: '2026-12-11T09:00:00Z', updated_at: '2026-12-11T09:00:00Z' }
// what the database holds after rubies-payout began the request and the outcome is unknown (begin_payout_request)
const LOCKED = { ...PENDING, status: 'processing', executed_by: 'admin@b.t', reviewed_by: 'admin@b.t', reviewed_at: '2026-12-11T10:00:00Z' }
const UNKNOWN_503 = [503, { error: 'payout_outcome_unknown', payout_request_id: ID, reference: 'BRD-UNK-77',
  hint: 'Rubies did not confirm the outcome. The request stays locked and nothing will be sent again. Use "Check with Rubies" after 15 minutes.' }]

// payout: [status, body] | 'abort' | [status, 'raw text']; rowsAfter: what admin-db returns once rubies-payout was called
async function run(name, { payout, rowsAfter = [LOCKED], reconcile = [200, { ok: false, decision: 'unresolved', request_status: 'processing' }] }, steps) {
  const st = { payoutCalls: 0, reconcileCalls: [], adminDbWrites: [], real: [], selects: [] }
  const browser = await chromium.launch({ executablePath: process.env.CHROME_EXE, headless: true })
  const ctx = await browser.newContext()
  await ctx.addInitScript(() => { localStorage.setItem('brandiór_admin_token', '22222222-3333-4444-8555-666666666666') })
  await ctx.route('**/*', async (route) => {
    const req = route.request(); const url = new URL(req.url())
    if (/supabase\.co|brandior\.africa/.test(url.host)) { st.real.push(req.url()); return route.abort() }
    if (url.hostname === '127.0.0.1') return route.continue()
    if (url.origin !== MOCK) return route.abort()
    const json = (b, s = 200) => route.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(b) })
    let body = {}; try { body = req.postDataJSON() ?? {} } catch {}
    if (url.pathname === '/functions/v1/admin-db') {
      if (body.op !== 'select') { st.adminDbWrites.push(body); return json({ data: [], error: null }) }
      const statusFilter = (body.chain ?? []).find((c) => c[0] === 'eq' && c[1] === 'status')?.[2]
      st.selects.push(statusFilter ?? 'all')
      const rows = (st.payoutCalls ? rowsAfter : [PENDING]).filter((r) => !statusFilter || r.status === statusFilter)
      return json({ data: rows, error: null, count: rows.length })
    }
    if (url.pathname === '/functions/v1/rubies-payout') {
      st.payoutCalls++
      if (payout === 'abort') return route.abort('connectionreset')
      const [s, b] = payout
      return typeof b === 'string' ? route.fulfill({ status: s, contentType: 'text/html', body: b }) : json(b, s)
    }
    if (url.pathname === '/functions/v1/admin-payout-request-reconcile') { st.reconcileCalls.push(body); const [s, b] = reconcile; return json(b, s) }
    return json({})
  })
  const page = await ctx.newPage()
  try {
    await page.goto(APP); await page.getByText('Pending Creator').first().waitFor({ timeout: 20000 })
    await steps(page, st)
  } catch (e) { check(`${name}: steps completed`, false, String(e.message).split('\n')[0]) }
  check(`${name}: no real host contacted`, st.real.length === 0, JSON.stringify(st.real))
  await browser.close(); return st
}
const approveBtn = (page) => page.getByRole('button', { name: 'Approve & Release Funds', exact: true })
const rejectBtn = (page) => page.getByRole('button', { name: 'Reject', exact: true })
const checkBtn = (page) => page.getByRole('button', { name: 'Check with Rubies' })
const banner = (page) => page.getByTestId('payout-outcome-unknown')
const toasts = (page) => page.evaluate(() => window.__toasts.map((t) => `${t.t}: ${t.m}`))
const approveOnce = async (page) => {
  await page.getByText('Pending Creator').first().click(); await page.waitForTimeout(200)
  await approveBtn(page).click(); await page.waitForTimeout(900)
}
const noDefiniteFailure = async (page) => {
  const all = (await toasts(page)).join(' | ') + ' ' + (await page.locator('body').innerText())
  return !/payout not made|transfer failed|payout failed|declined/i.test(all)
}

// U1 — payout_outcome_unknown: clear message, request locked, only Check with Rubies
await run('U1 payout_outcome_unknown', { payout: UNKNOWN_503 }, async (page, st) => {
  await approveOnce(page)
  await banner(page).waitFor({ timeout: 5000 })
  const text = (await banner(page).innerText()).replace(/\s+/g, ' ')
  check('U1 message: outcome unknown', /outcome unknown/i.test(text), text.slice(0, 120))
  check('U1 message: the withdrawal request stays locked', /request stays locked/i.test(text))
  check('U1 message: use Check with Rubies', /Check with Rubies/.test(text))
  check('U1 message: nothing will be sent again; do not pay another way', /nothing will be sent again/i.test(text) && /another way/i.test(text))
  check('U1 the payout reference is shown', text.includes('BRD-UNK-77'))
  check('U1 never says "Payout not made" (toast or page)', await noDefiniteFailure(page), (await toasts(page)).join(' | '))
  check('U1 the queue switched to the Locked view and shows the request as Locked', st.selects.at(-1) === 'processing'
    && (await page.getByText('Locked', { exact: true }).count()) >= 1, st.selects.join(','))
  check('U1 no Approve and no Reject for the request', (await approveBtn(page).count()) === 0 && (await rejectBtn(page).count()) === 0)
  check('U1 Check with Rubies is offered (the existing reconciliation path)', (await checkBtn(page).count()) === 1)
  check('U1 rubies-payout called exactly once; nothing written from the browser (no notification, email, status change)',
    st.payoutCalls === 1 && st.adminDbWrites.length === 0, JSON.stringify({ payout: st.payoutCalls, writes: st.adminDbWrites }))
  check('U1 reconciliation is not called automatically', st.reconcileCalls.length === 0)
  // U2 — Check with Rubies uses ONLY the reconciliation function with ONLY the request id; never rubies-payout
  await checkBtn(page).click(); await page.getByTestId('rubies-check-result').waitFor({ timeout: 5000 })
  check('U2 Check with Rubies → admin-payout-request-reconcile with only { payout_request_id }',
    st.reconcileCalls.length === 1 && JSON.stringify(st.reconcileCalls[0]) === JSON.stringify({ payout_request_id: ID }), JSON.stringify(st.reconcileCalls))
  check('U2 …and never calls rubies-payout again', st.payoutCalls === 1)
  check('U2 unresolved answer: still locked, still no Approve / Reject, banner still shown',
    (await approveBtn(page).count()) === 0 && (await rejectBtn(page).count()) === 0 && (await banner(page).count()) === 1)
})

// U3 — stale list: the queue still returns the request as "pending" after the unknown answer
await run('U3 unknown + stale pending row', { payout: UNKNOWN_503, rowsAfter: [PENDING] }, async (page, st) => {
  await approveOnce(page)
  await page.getByText('All', { exact: true }).click(); await page.waitForTimeout(600)
  if ((await banner(page).count()) === 0) { await page.getByText('Pending Creator').first().click(); await page.waitForTimeout(200) }
  check('U3 banner shown even though the row says pending', (await banner(page).count()) === 1)
  check('U3 no Approve / Reject offered for it (no second payout, no reject of a payout that may have left)',
    (await approveBtn(page).count()) === 0 && (await rejectBtn(page).count()) === 0)
  check('U3 rubies-payout still called only once; no browser writes', st.payoutCalls === 1 && st.adminDbWrites.length === 0)
})

// U4 — no answer at all (connection dropped), gateway timeout with an HTML body, and an unexpected 500 without a code
for (const [name, payout] of [['U4a connection dropped', 'abort'], ['U4b 504 gateway timeout (HTML)', [504, '<html>Gateway Timeout</html>']],
  ['U4c 500 unexpected error (no code)', [500, { error: 'Could not process this payout right now. Please try again later.' }]]]) {
  await run(name, { payout, rowsAfter: [LOCKED] }, async (page, st) => {
    await approveOnce(page)
    const t = (await toasts(page)).join(' | ')
    check(`${name}: told the outcome is not confirmed (may or may not have been made)`, /may or may not have been made/i.test(t), t.slice(0, 160))
    check(`${name}: never "Payout not made"`, await noDefiniteFailure(page), t.slice(0, 160))
    check(`${name}: no Approve / Reject; Check with Rubies offered once the server shows it locked`,
      (await approveBtn(page).count()) === 0 && (await rejectBtn(page).count()) === 0 && (await checkBtn(page).count()) === 1)
    check(`${name}: one payout call, no browser writes`, st.payoutCalls === 1 && st.adminDbWrites.length === 0)
  })
}

// U4d — no answer, but the server shows the request still pending (the payout never started): it is payable again
await run('U4d no answer, request still pending', { payout: 'abort', rowsAfter: [PENDING] }, async (page, st) => {
  await approveOnce(page)
  if ((await approveBtn(page).count()) === 0) { await page.getByText('Pending Creator').first().click(); await page.waitForTimeout(200) }
  check('U4d no "Payout not made"', await noDefiniteFailure(page))
  check('U4d the server shows it pending (not locked) → Approve available again, no Check with Rubies', (await approveBtn(page).count()) === 1 && (await checkBtn(page).count()) === 0)
  check('U4d one payout call so far', st.payoutCalls === 1)
})

// U5 — definite failures keep their existing "Payout not made" handling and the request stays payable
for (const [name, payout, msg] of [
  ['U5a definite decline (400, code 51)', [400, { error: 'Could not process this payout right now. Please try again later.', code: '51' }], /Payout not made: Could not process this payout/],
  ['U5b earnings transfer pending (503, request handed back)', [503, { error: 'earnings_transfer_pending' }], /Payout not made: The creator's earnings transfer is still being confirmed/],
  ['U5c payout already in progress (409)', [409, { error: 'payout_already_in_progress' }], /Payout not made: A payout for this creator is already in progress/],
]) {
  await run(name, { payout, rowsAfter: [PENDING] }, async (page) => {
    await approveOnce(page)
    const t = (await toasts(page)).join(' | ')
    check(`${name}: existing message kept`, msg.test(t), t.slice(0, 160))
    check(`${name}: no unknown-outcome banner`, (await banner(page).count()) === 0)
    if ((await page.getByText('Pending Creator').count()) && (await approveBtn(page).count()) === 0) { await page.getByText('Pending Creator').first().click(); await page.waitForTimeout(200) }
    check(`${name}: request is back in Pending and can be approved again`, (await approveBtn(page).count()) === 1)
  })
}

// U6 — a confirmed payout is unchanged
await run('U6 success', { payout: [200, { ok: true, payout_request_id: ID, request_status: 'approved', reference: 'BRD-OK-1', amount: 6000 }],
  rowsAfter: [{ ...PENDING, status: 'approved', payout_reference: 'BRD-OK-1' }] }, async (page) => {
  await approveOnce(page)
  const t = (await toasts(page)).join(' | ')
  check('U6 approved toast unchanged', /Payout of ₦6,000 approved for Pending Creator/.test(t), t)
  check('U6 no unknown-outcome banner', (await banner(page).count()) === 0)
})

// U7 — after Rubies confirms (Check with Rubies → confirmed_failure), the unknown state ends and the request is payable
await run('U7 unknown then confirmed failure', { payout: UNKNOWN_503, reconcile: [200, { ok: true, decision: 'confirmed_failure', request_status: 'pending' }] }, async (page, st) => {
  await approveOnce(page)
  await checkBtn(page).click(); await page.getByTestId('rubies-check-result').waitFor({ timeout: 5000 })
  check('U7 banner removed after a definitive Rubies answer', (await banner(page).count()) === 0)
  check('U7 still exactly one payout call', st.payoutCalls === 1)
})

console.log(results.join('\n')); console.log(`${results.length - failed}/${results.length} UI checks passed`)
process.exit(failed ? 1 : 0)
