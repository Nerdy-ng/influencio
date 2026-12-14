// UI journey test for website PR #45 (withdrawal-only KYC). Runs the real app (vite dev server of the PR branch) in
// Chromium with EVERY backend call answered by mocks. The app is started with VITE_SUPABASE_URL pointing at a fake host
// (mock-supabase.invalid); any request to another non-local host is aborted and recorded, and the run fails if anything
// tries to reach a real Supabase project. No real BVN/NIN, KYC, payment or payout is possible.
import { chromium } from 'playwright-core'

const APP = 'http://127.0.0.1:5219'
const MOCK = 'https://mock-supabase.invalid'
const EXE = process.env.CHROME_EXE
const UID = '11111111-2222-4333-8444-555555555555'
const results = []; let failed = 0
const check = (label, ok, detail = '') => { results.push(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ' — ' + detail : ''}`); if (!ok) failed++ }

const b64u = s => Buffer.from(s).toString('base64url')
const jwt = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' })) + '.' + b64u(JSON.stringify({ sub: UID, role: 'authenticated', aud: 'authenticated', exp: 4102444800, email: 'creator@mock.test' })) + '.sig'
const user = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'creator@mock.test', app_metadata: { role: 'creator' }, user_metadata: { full_name: 'Mock Creator' }, created_at: '2026-01-01T00:00:00Z' }
const session = { access_token: jwt, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user }
const profile = { id: UID, full_name: 'Mock Creator', first_name: 'Mock', last_name: 'Creator', role: 'Talent', has_creator_access: true, has_brand_access: false, active_workspace: 'creator', handle: 'mock', status: 'active', names_confirmed_at: '2026-01-01T00:00:00Z', phone: '+2348000000000', location: 'Lagos', niches: ['beauty'], extra_pitches: 0, created_at: '2026-01-01T00:00:00Z' }
const priv = { ...profile, payout_accounts: [{ id: 'acc1', bankName: 'Mock Bank', accountNumber: '0123456789', accountName: 'MOCK CREATOR', isDefault: true }], identity_verified: false, rubies_account_number: null, wallet_balance: 0, phone: '+2348000000000' }

async function run(name, scenario) {
  const st = { calls: [], external: [], realSupabase: [], status: scenario.status ?? { ok: true, verified: false, stages: {}, open_request: false, can_verify: false }, balance: scenario.balance ?? null }
  const browser = await chromium.launch({ executablePath: EXE, headless: true })
  const ctx = await browser.newContext()
  await ctx.addInitScript(([s, u]) => {
    localStorage.setItem('sb-mock-supabase-auth-token', JSON.stringify(s))
    localStorage.setItem('brandiór_user', JSON.stringify(u)); localStorage.setItem('brandiór_workspace', 'creator'); localStorage.setItem('brandiór_role', 'talent')
  }, [session, user])
  await ctx.route('**/*', async (route) => {
    const req = route.request(); const url = new URL(req.url())
    if (/supabase\.co|brandior\.africa/.test(url.host)) { st.realSupabase.push(req.url()); return route.abort() }
    if (url.origin === APP || url.hostname === '127.0.0.1' || url.hostname === 'localhost') return route.continue()
    if (url.origin !== MOCK) { st.external.push(url.host); return route.abort() }
    const p = url.pathname; const accObj = (req.headers()['accept'] || '').includes('vnd.pgrst.object')
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    let body = {}; try { body = req.postDataJSON() ?? {} } catch {}
    if (p.startsWith('/auth/v1/user')) return json(user)
    if (p.startsWith('/auth/v1/token')) return json(session)
    if (p.startsWith('/auth/v1/')) return json({})
    if (p.startsWith('/functions/v1/')) {
      const fn = p.split('/')[3]; st.calls.push(fn)
      if (fn === 'rubies-balance') return json(st.balance === null ? { ok: false } : { ok: true, balance: st.balance })
      if (fn === 'rubies-kyc') { st.kycBody = body; st.status = { ...st.status, stages: { rubies_bvn: 'verified', rubies_nin: 'verified' } }; return json({ ok: true, stages: st.status.stages, wallet: true, next: 'identifyorg' }) }
      if (fn === 'identifyorg-kyc') { st.status = { ...st.status, stages: { ...st.status.stages, identifyorg: 'pending' } }; return json({ applicant_url: 'https://identify.mock.invalid/session/1' }) }
      return json({ ok: true })
    }
    if (p.startsWith('/rest/v1/rpc/')) {
      const fn = p.split('/')[4]; st.calls.push('rpc:' + fn)
      if (fn === 'request_withdrawal') return json(scenario.request(st))
      if (fn === 'my_withdrawal_verification_status') return json(st.status)
      if (fn === 'get_my_private_profile') return json(priv)
      if (fn === 'my_verification_unlocked') return json(false)
      return json(null)
    }
    if (p.startsWith('/rest/v1/profiles')) return req.method() === 'GET' ? json(accObj ? profile : [profile]) : json(accObj ? profile : [])
    if (p.startsWith('/rest/v1/site_settings')) return json(accObj ? { key: 'x', value: '{}' } : [])
    if (p.startsWith('/rest/v1/')) { if (req.method() === 'HEAD') return route.fulfill({ status: 200, headers: { 'content-range': '0-0/0' }, body: '' }); return accObj ? json({ code: 'PGRST116', message: 'no rows' }, 406) : json([]) }
    return json({})
  })
  const page = await ctx.newPage()
  page.on('pageerror', e => st.pageErrors = (st.pageErrors || 0) + 1)
  try { await scenario.steps(page, st) } catch (e) { check(`${name}: steps completed`, false, String(e.message).split('\n')[0]) }
  check(`${name}: no request reached a real Supabase / Brandior host`, st.realSupabase.length === 0, st.realSupabase.join(', '))
  await browser.close()
  return st
}
const kycCalls = st => st.calls.filter(c => c === 'rubies-kyc' || c === 'identifyorg-kyc' || c === 'rubies-create-wallet')
const openTx = async page => { await page.goto(`${APP}/creator/transactions`); await page.getByText('Wallet Balance').first().waitFor({ timeout: 20000 }); await page.waitForTimeout(800) }

// U1 — page load: wallet card ₦0, no text, no KYC, no withdrawal request
await run('U1 wallet page load', { request: () => ({}), steps: async (page, st) => {
  await openTx(page)
  const card = await page.locator("div[style*='linear-gradient']", { has: page.getByText('Wallet Balance', { exact: true }) }).first().innerText()
  check('U1 wallet card shows ₦0 with no explanatory text', /₦0/.test(card) && !/Funds arrive|opens after|Available to withdraw/i.test(card), card.replace(/\n/g, ' | '))
  check('U1 opening the wallet makes no KYC call and no withdrawal request', kycCalls(st).length === 0 && !st.calls.includes('rpc:request_withdrawal'), st.calls.join(','))
  check('U1 no BVN/NIN form on the page', await page.getByText(/BVN/).count() === 0)
} })
// U2 — no earnings
await run('U2 no earnings', { request: () => ({ ok: false, state: 'not_eligible', reason: 'no_earnings', in_hold: 0, next_available_at: null }), steps: async (page, st) => {
  await openTx(page); await page.getByRole('button', { name: 'Withdraw', exact: true }).click()
  await page.getByText('Nothing to withdraw yet').waitFor({ timeout: 8000 })
  check('U2 Withdraw with no earnings → "Nothing to withdraw yet", explanation shown', await page.getByText(/don't have any earnings ready/).count() > 0)
  check('U2 no verification form, no KYC call', await page.getByText('Verify to withdraw').count() === 0 && kycCalls(st).length === 0)
} })
// U3 — in 7-day hold
await run('U3 in hold', { request: () => ({ ok: false, state: 'not_eligible', reason: 'in_hold', in_hold: 20000, next_available_at: '2026-12-15T10:00:00Z' }), steps: async (page, st) => {
  await openTx(page); await page.getByRole('button', { name: 'Withdraw', exact: true }).click()
  await page.getByText('Nothing to withdraw yet').waitFor({ timeout: 8000 })
  check('U3 earnings in hold → 7-day hold message with date', await page.getByText(/7-day security hold until 15 Dec 2026/).count() > 0)
  check('U3 no verification form, no KYC call', await page.getByText('Verify to withdraw').count() === 0 && kycCalls(st).length === 0)
} })
// U4 — restricted, U5 — brand / not a creator
for (const [code, res, text] of [['U4 restricted', { ok: false, state: 'restricted', error: 'withdrawals_restricted' }, /Withdrawals are paused/], ['U5 brand (not_creator)', { ok: false, error: 'not_creator' }, /Withdrawal unavailable/]]) {
  await run(code, { request: () => res, steps: async (page, st) => {
    await openTx(page); await page.getByRole('button', { name: 'Withdraw', exact: true }).click()
    await page.getByText(text).first().waitFor({ timeout: 8000 })
    check(`${code} → ${text.source}; no verification form, no KYC call`, await page.getByText('Verify to withdraw').count() === 0 && kycCalls(st).length === 0)
  } })
}
// U6 — eligible + unverified: full BVN → NIN → IdentifyOrg journey, then the withdraw form
await run('U6 full verification journey', { request: () => ({ ok: true, state: 'verification_required', request_id: 'req1', expires_at: '2026-12-18T10:00:00Z', next_stage: 'rubies_bvn' }), steps: async (page, st) => {
  await openTx(page)
  check('U6 before pressing Withdraw: no KYC call', kycCalls(st).length === 0)
  await page.getByRole('button', { name: 'Withdraw', exact: true }).click()
  await page.getByText('Verify to withdraw').waitFor({ timeout: 8000 })
  check('U6 modal states the deadline from the server request (18 Dec)', await page.getByText(/Complete it by 18 Dec/).count() > 0)
  check('U6 step 1 BVN and step 2 NIN shown, ID check not yet', await page.getByText('Step 1 · BVN').count() > 0 && await page.getByText('Step 2 · NIN').count() > 0 && await page.getByRole('button', { name: /Start ID check/ }).count() === 0)
  await page.getByRole('button', { name: /Verify BVN and NIN/ }).click()          // empty legal name must be refused client-side, no call
  await page.getByText(/Enter your legal first and last name/).waitFor({ timeout: 5000 })
  check('U6 missing legal name → refused before any KYC call', kycCalls(st).length === 0)
  const inputs = page.locator('input'); const labels = ['Legal first name', 'Legal last name']
  for (const l of labels) await page.locator(`label:has-text("${l}") + input`).fill(l === 'Legal first name' ? 'Mock' : 'Creator')
  await page.getByPlaceholder('DD/MM/YYYY').fill('01011990')
  const nums = page.getByPlaceholder('11 digits'); await nums.nth(0).fill('00000000000'); await nums.nth(1).fill('00000000001')   // obviously fake; mocked
  await page.getByRole('button', { name: /Verify BVN and NIN/ }).click()
  await page.getByRole('button', { name: /Start ID check/ }).waitFor({ timeout: 8000 })
  check('U6 rubies-kyc called once with BVN + NIN + legal name + DOB (YYYY-MM-DD)', st.calls.filter(c => c === 'rubies-kyc').length === 1 && st.kycBody?.bvn === '00000000000' && st.kycBody?.nin === '00000000001' && st.kycBody?.dob === '1990-01-01' && !!st.kycBody?.firstName, JSON.stringify({ ...st.kycBody, bvn: '…', nin: '…' }))
  check('U6 IdentifyOrg not called before BVN + NIN passed', !st.calls.slice(0, st.calls.indexOf('rubies-kyc')).includes('identifyorg-kyc'))
  const popup = page.waitForEvent('popup', { timeout: 8000 }).catch(() => null)
  await page.getByRole('button', { name: /Start ID check/ }).click()
  const pop = await popup
  await page.getByText(/waiting for the result of your ID check/).waitFor({ timeout: 8000 })
  check('U6 step 3: identifyorg-kyc called once and the ID check opens in a new tab', st.calls.filter(c => c === 'identifyorg-kyc').length === 1 && !!pop, pop ? pop.url() : 'no popup')
  st.status = { ...st.status, verified: true, stages: { rubies_bvn: 'verified', rubies_nin: 'verified', identifyorg: 'verified' } }; st.balance = 20000
  await page.getByRole('button', { name: /I've finished — check again/ }).click()
  await page.getByText('Mock Bank').first().waitFor({ timeout: 8000 })
  check('U6 once verified, the normal withdraw form opens with the payout account', await page.getByText('Mock Bank').count() > 0)
  check('U6 no payout request was submitted by the test', !st.calls.some(c => /payout/.test(c)))
} })
// U7 — already verified
await run('U7 verified creator', { balance: 20000, status: { ok: true, verified: true, stages: { rubies_bvn: 'verified', rubies_nin: 'verified', identifyorg: 'verified' } }, request: () => ({ ok: true, state: 'verified' }), steps: async (page, st) => {
  await openTx(page); await page.getByRole('button', { name: 'Withdraw', exact: true }).click()
  await page.getByText('Mock Bank').first().waitFor({ timeout: 8000 })
  check('U7 verified → straight to the withdraw form, no verification step, no KYC call', await page.getByText('Verify to withdraw').count() === 0 && kycCalls(st).length === 0)
} })
// U8 — other pages: settings, payout settings, profile, workspace switch, pitches (+ pitch-pack modal)
await run('U8 other pages', { request: () => ({}), steps: async (page, st) => {
  for (const path of ['/creator/settings', '/creator/payout-settings', '/creator/profile', '/workspace-select', '/creator/pitches']) {
    await page.goto(APP + path); await page.waitForLoadState('networkidle').catch(() => {}); await page.waitForTimeout(1200)
  }
  check('U8 settings / payout settings / profile / workspace switch / pitches: no KYC call, no withdrawal request', kycCalls(st).length === 0 && !st.calls.includes('rpc:request_withdrawal'), st.calls.filter(c => !c.startsWith('rpc:get_')).join(','))
  check('U8 no BVN / NIN / "Verify now" prompt on those pages', await page.getByText(/Verify now|Complete Verification|Enter your BVN/).count() === 0)
  const buy = page.getByRole('button', { name: /buy|get more|pitch pack|top up/i }).first()
  if (await buy.count()) {
    await buy.click(); await page.waitForTimeout(800)
    check('U8 pitch-pack modal (unverified): card payment offered, wallet payment hidden, no verification prompt', await page.getByRole('button', { name: /Pay by Card/ }).count() > 0 && await page.getByRole('button', { name: /Pay from Wallet/ }).count() === 0 && await page.getByText(/Complete Verification/).count() === 0)
    check('U8 opening the pitch-pack modal makes no KYC call', kycCalls(st).length === 0)
  } else check('U8 pitch-pack buy button found', false, 'button not found')
} })

console.log(results.join('\n')); console.log(`${results.length - failed}/${results.length} UI checks passed`)
process.exit(failed ? 1 : 0)
