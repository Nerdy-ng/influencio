// Payout Queue "Check with Rubies" — browser test of the real PayoutApprovalPanel (tests/admin-payout/ui/harness.html)
// with every backend call mocked. Start the dev server with a fake Supabase host:
//   VITE_SUPABASE_URL=https://mock-supabase.invalid VITE_SUPABASE_ANON_KEY=mock vite --port 5220 --strictPort --host 127.0.0.1
//   CHROME_EXE=<Chrome for Testing> node tests/admin-payout/ui/payout-queue-ui.mjs        (needs playwright-core)
// Anything aimed at a real Supabase / Brandior host fails the run. No payout can be made.
import { chromium } from 'playwright-core'

const APP = 'http://127.0.0.1:5220/tests/admin-payout/ui/harness.html'
const MOCK = 'https://mock-supabase.invalid'
const results = []; let failed = 0
const check = (label, ok, detail = '') => { results.push(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ' — ' + detail : ''}`); if (!ok) failed++ }

const LOCKED  = { id: '11111111-0000-4000-8000-000000000001', user_id: 'u1', creator_name: 'Locked Creator', creator_handle: 'locked', amount: 6000, bank_name: 'GT Bank', account_number: '0123456789', account_name: 'LOCKED', status: 'processing', executed_by: 'admin@b.t', payout_reference: null, reviewed_by: 'admin@b.t', reviewed_at: '2026-12-10T10:00:00Z', created_at: '2026-12-10T09:00:00Z', updated_at: '2026-12-10T10:00:00Z' }
const OLDCLAIM = { ...LOCKED, id: '11111111-0000-4000-8000-000000000002', creator_name: 'Old Panel Claim', executed_by: null }          // processing, never executed → not locked
const APPROVED = { ...LOCKED, id: '11111111-0000-4000-8000-000000000003', creator_name: 'Paid Creator', status: 'approved', payout_reference: 'BRD-PAID-1' }
const PENDING  = { ...LOCKED, id: '11111111-0000-4000-8000-000000000004', creator_name: 'Pending Creator', status: 'pending', executed_by: null, reviewed_by: null, reviewed_at: null }

async function run(name, reconcile, steps) {
  const st = { reconcileCalls: [], payoutCalls: 0, adminDbWrites: [], real: [] }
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
      return json({ data: [LOCKED, OLDCLAIM, APPROVED, PENDING], error: null, count: 4 })
    }
    if (url.pathname === '/functions/v1/admin-payout-request-reconcile') { st.reconcileCalls.push(body); const [s, b] = reconcile; return json(b, s) }
    if (url.pathname === '/functions/v1/rubies-payout') { st.payoutCalls++; return json({ error: 'must not be called' }, 500) }
    return json({})
  })
  const page = await ctx.newPage()
  try {
    await page.goto(APP); await page.getByText('Locked Creator').first().waitFor({ timeout: 20000 })
    await steps(page, st)
  } catch (e) { check(`${name}: steps completed`, false, String(e.message).split('\n')[0]) }
  check(`${name}: no real host contacted; rubies-payout never called; no request written from the browser`,
    st.real.length === 0 && st.payoutCalls === 0 && st.adminDbWrites.length === 0, JSON.stringify({ real: st.real.length, payout: st.payoutCalls, writes: st.adminDbWrites.length }))
  await browser.close(); return st
}
const expand = async (page, who) => { await page.getByText(who).first().click(); await page.waitForTimeout(250) }
const checkWith = (page) => page.getByRole('button', { name: 'Check with Rubies' })
const resultText = async (page) => (await page.getByTestId('rubies-check-result').innerText()).replace(/\s+/g, ' ')

// U1 — the action appears only for an eligible locked request
await run('U1 visibility', [200, {}], async (page) => {
  for (const [who, expected] of [['Locked Creator', 1], ['Old Panel Claim', 0], ['Paid Creator', 0], ['Pending Creator', 0]]) {
    await expand(page, who)
    check(`U1 "${who}" shows Check with Rubies: ${expected ? 'yes' : 'no'}`, (await checkWith(page).count()) === expected)
    await expand(page, who)                                   // collapse
  }
  await expand(page, 'Locked Creator')
  check('U1 a locked request offers no Approve & Release / Reject', (await page.getByRole('button', { name: 'Approve & Release Funds', exact: true }).count()) === 0 && (await page.getByRole('button', { name: 'Reject', exact: true }).count()) === 0)
  await expand(page, 'Locked Creator'); await expand(page, 'Pending Creator')
  check('U1 a pending request still offers Approve & Release (unchanged)', (await page.getByRole('button', { name: 'Approve & Release Funds', exact: true }).count()) === 1)
})
const OUTCOMES = [
  ['U2 confirmed success', [200, { ok: true, decision: 'confirmed_success', request_status: 'approved', payout_reference: 'BRD-OK-1' }], /Rubies confirmed the payout was made/, 'confirmed_success'],
  ['U3 confirmed failure', [200, { ok: true, decision: 'confirmed_failure', request_status: 'pending' }], /confirmed the payout failed and no money left/, 'confirmed_failure'],
  ['U4 unresolved (25 / processing / no answer)', [200, { ok: false, decision: 'unresolved', request_status: 'processing', tsq: { reference: 'BRD-UNK-1', outcome: 'pending', detail: 'tsq_no_record' } }], /could not confirm the outcome .* stays locked and nothing was sent/, 'unresolved'],
  ['U5 inconsistent records', [200, { ok: false, decision: 'inconsistent', request_status: 'processing' }], /do not match .* stays locked/, 'inconsistent'],
  ['U6 too recent (409)', [409, { ok: false, decision: 'too_recent', request_status: 'processing' }], /less than 15 minutes ago/, 'too_recent'],
  ['U7 concurrent (409)', [409, { ok: false, decision: 'in_progress' }], /Another admin is checking or paying/, 'in_progress'],
  ['U8 session expired (401)', [401, { error: 'unauthorized' }], /Could not check with Rubies.* Nothing was sent/, 'unauthorized'],
]
for (const [name, reconcile, text, decision] of OUTCOMES) {
  await run(name, reconcile, async (page, st) => {
    await expand(page, 'Locked Creator'); await checkWith(page).click()
    await page.getByTestId('rubies-check-result').waitFor({ timeout: 8000 })
    const t = await resultText(page)
    check(`${name}: message shown clearly`, text.test(t), t.slice(0, 140))
    check(`${name}: decision code shown`, t.includes(decision), t.slice(-80))
    check(`${name}: called reconcile once with ONLY the request id`, st.reconcileCalls.length === 1 && JSON.stringify(st.reconcileCalls[0]) === JSON.stringify({ payout_request_id: LOCKED.id }), JSON.stringify(st.reconcileCalls))
  })
}

console.log(results.join('\n')); console.log(`${results.length - failed}/${results.length} UI checks passed`)
process.exit(failed ? 1 : 0)
