// Minimum amounts v2 (owner rules 2026-12-15/16): ONE setting, the minimum for a new collab; any amount, any time;
// typo guard only; the creator-rate minimum is tied to it; the withdrawal minimum is fixed. Run: deno test --allow-read tests/admin-minimums/
import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts'
import * as M from '../../src/lib/minimumAmounts.js'
// The helpers are plain JavaScript; loosen their inferred return types for the checks below.
// deno-lint-ignore no-explicit-any
const L = M as any
const { parseAmount, isBigChange, checkChange, messageFor, minimumsFromRows, FALLBACK_MINIMUMS } = L

const src = new URL('../../src/', import.meta.url)
const read = (p: string) => Deno.readTextFile(new URL(p, src))

Deno.test('parseAmount: whole naira of at least ₦1; ₦ signs, commas and spaces are fine', () => {
  assertEquals(parseAmount('25000'), { amount: 25000 })
  assertEquals(parseAmount('₦25,000'), { amount: 25000 })
  assertEquals(parseAmount(' 25 000 '), { amount: 25000 })
  assertEquals(parseAmount('1'), { amount: 1 })
  assertEquals(parseAmount('2500000'), { amount: 2500000 })
  for (const bad of ['', '0', '-5', 'abc', '12.50', '1e5', '₦']) assert(parseAmount(bad).error, `accepted ${bad}`)
})

Deno.test('isBigChange: more than 10× up or less than a tenth down', () => {
  assertEquals(isBigChange(20000, 200000), false)   // exactly 10×
  assertEquals(isBigChange(20000, 200001), true)
  assertEquals(isBigChange(20000, 2000), false)     // exactly a tenth
  assertEquals(isBigChange(20000, 1999), true)
  assertEquals(isBigChange(20000, 25000), false)
})

Deno.test('checkChange: small change goes straight through; big change needs the amount typed twice', () => {
  assertEquals(checkChange({ current: 20000, raw: '25,000' }), { amount: 25000, confirm_amount: null })
  assertEquals(checkChange({ current: 20000, raw: '2000000' }), { needsConfirm: true, amount: 2000000 })
  assert(checkChange({ current: 20000, raw: '2000000', confirmRaw: '200000' }).error)
  assertEquals(checkChange({ current: 20000, raw: '2000000', confirmRaw: '₦2,000,000' }), { amount: 2000000, confirm_amount: 2000000 })
  assertEquals(checkChange({ current: 20000, raw: '1000' }), { needsConfirm: true, amount: 1000 })
  assert(checkChange({ current: 20000, raw: '20000' }).error, 'same amount must be refused')
  assert(checkChange({ current: 20000, raw: '0' }).error)
})

Deno.test('messageFor: every server refusal has a plain-English message', () => {
  for (const e of ['unauthorized', 'session_expired', 'not_admin', 'forbidden', 'invalid_amount', 'confirm_mismatch', 'unchanged', 'unexpected_fields']) {
    const m = messageFor({ error: e })
    assert(m && !/undefined|NaN/.test(m), `${e}: ${m}`)
  }
  assert(messageFor({ error: 'confirm_required', current: 20000, amount: 2000000 }).includes('₦2,000,000'))
  assertEquals(messageFor({ error: 'something_new', message: 'Server says no.' }), 'Server says no.')
})

Deno.test('minimumsFromRows: live values replace the fallback; bad rows are ignored; creator rate tied to the collab minimum', () => {
  assertEquals(minimumsFromRows(null), FALLBACK_MINIMUMS)
  assertEquals(minimumsFromRows([
    { kind: 'booking', amount: 25000 }, { kind: 'creator_rate', amount: '30000' }, { kind: 'withdrawal', amount: 5000 },
    { kind: 'unknown', amount: 1 }, { kind: 'booking', amount: 0 },
  ]), { booking: 25000, creator_rate: 25000, withdrawal: 5000 })
  assertEquals(minimumsFromRows([{ kind: 'booking', amount: 12000 }]), { booking: 12000, creator_rate: 12000, withdrawal: 5000 })
})

Deno.test('rate cards follow the setting; job-post budgets are out of scope and unchanged', async () => {
  for (const p of ['pages/BrandDashboard.jsx', 'components/admin/JobPostsPanel.jsx']) {
    const s = await read(p)
    assert(!s.includes('platformMinimums'), `${p} is out of scope (job-post budget stays fixed)`)
    assert(/<\s*20000\b/.test(s), `${p} keeps its fixed ₦20,000 budget check`)
  }
  for (const p of ['pages/TalentDashboard.jsx', 'components/creator/RateCardTab.jsx']) {
    const s = await read(p)
    assert(!/const MIN_RATE = 20000/.test(s), `${p} still has a fixed MIN_RATE`)
    assert(s.includes('usePlatformMinimums().creator_rate'), `${p} must show the live creator-rate minimum`)
  }
  assert(!(await read('pages/HowItWorksPage.jsx')).includes('₦20,000'))
})

Deno.test('admin screen: wired into Finance, talks only to admin-platform-minimums', async () => {
  const admin = await read('pages/admin/AdminPanel.jsx')
  assert(admin.includes('"minimums":       () => <MinimumAmountsPanel'))
  assert(/"pay-config", "minimums"/.test(admin))
  const panel = await read('components/admin/MinimumAmountsPanel.jsx')
  assert(panel.includes('"admin-platform-minimums"'))
  assert(!/site_settings|adminDb/.test(panel), 'the screen must not write settings directly')
  assert(!/\bkind\b/.test(panel), 'one setting: the screen never sends a kind')
  assert(panel.includes('action: "set", amount'))
})
