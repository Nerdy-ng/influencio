// "Minimum amounts" admin screen (stage 1 of admin-set minimums): helpers and wiring.
//   deno test --allow-read tests/admin-minimums/minimum-amounts.test.ts
import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts'
import {
  addDays, buildChanges, DEFAULT_LIMITS, describeChanges, emptyForm, formatNaira, formatStart, lagosToday, messageFor,
} from '../../src/lib/minimumAmounts.js'

const TODAY = '2026-12-14'
const CURRENT = { booking: 20000, creator_rate: 20000, withdrawal: 5000 }
const form = (rows: Record<string, Record<string, string>>) => {
  const f = emptyForm(TODAY) as Record<string, Record<string, string>>
  for (const [k, v] of Object.entries(rows)) f[k] = { ...f[k], ...v }
  return f
}
const build = (rows: Record<string, Record<string, string>>) => buildChanges(form(rows), { today: TODAY, current: CURRENT })

Deno.test('dates: Lagos today (UTC+1), adding days, start shown as a Lagos date', () => {
  assertEquals(lagosToday(Date.parse('2026-12-14T22:59:00Z')), '2026-12-14')
  assertEquals(lagosToday(Date.parse('2026-12-14T23:00:00Z')), '2026-12-15')
  assertEquals(addDays('2026-12-14', 30), '2027-01-13')
  assertEquals(formatStart('2027-01-12T23:00:00+00:00'), '2027-01-13')
  assertEquals(formatStart(null), 'Since launch')
  assertEquals(formatNaira(20000), '₦20,000')
})

Deno.test('empty form: booking defaults to a date 30 days ahead; others start immediately', () => {
  const f = emptyForm(TODAY) as Record<string, Record<string, string>>
  assertEquals(f.booking, { amount: '', when: 'date', date: '2027-01-13' })
  assertEquals(f.withdrawal.when, 'now')
  assertEquals(f.creator_rate.when, 'now')
})

Deno.test('buildChanges: only filled rows are sent, immediate = null start, today = immediate', () => {
  assertEquals(build({ withdrawal: { amount: '4,000' } }), { changes: [{ kind: 'withdrawal', amount: 4000, starts_on: null }] })
  assertEquals(build({ withdrawal: { amount: '4000', when: 'date', date: TODAY } }).changes, [{ kind: 'withdrawal', amount: 4000, starts_on: null }])
  assertEquals(build({ creator_rate: { amount: '25000', when: 'date', date: '2027-01-20' }, booking: { amount: '25000', date: '2027-01-20' } }).changes,
    [{ kind: 'booking', amount: 25000, starts_on: '2027-01-20' }, { kind: 'creator_rate', amount: 25000, starts_on: '2027-01-20' }])
})

Deno.test('buildChanges: plain-English refusals before anything is sent', () => {
  const err = (rows: Record<string, Record<string, string>>) => (build(rows) as { error?: string }).error ?? 'none'
  assertEquals(err({}), 'Enter at least one new amount.')
  assert(err({ withdrawal: { amount: 'abc' } }).includes('enter an amount'))
  assert(err({ withdrawal: { amount: '4000.50' } }).includes('whole naira'))
  assertEquals(err({ withdrawal: { amount: '999' } }), 'Minimum withdrawal must be between ₦1,000 and ₦100,000.')
  assertEquals(err({ booking: { amount: '1000001' } }), 'Minimum booking (collab) amount must be between ₦5,000 and ₦1,000,000.')
  assert(err({ booking: { amount: '15000', date: '2027-01-12' } }).includes('earliest start date is 2027-01-13'))
  assert(err({ withdrawal: { amount: '4000', when: 'date', date: '2026-12-13' } }).includes('in the past'))
  assert(err({ withdrawal: { amount: '4000', when: 'date', date: '2027-12-16' } }).includes('can’t be after 2027-12-15'))
  assert(err({ withdrawal: { amount: '4000', when: 'date', date: '' } }).includes('pick a start date'))
  assertEquals(err({ withdrawal: { amount: '5000' } }), 'Minimum withdrawal is already ₦5,000.')
})

Deno.test('describeChanges: one confirmation line per change', () => {
  assertEquals(describeChanges([{ kind: 'withdrawal', amount: 4000, starts_on: null }, { kind: 'booking', amount: 15000, starts_on: '2027-01-13' }], CURRENT), [
    'Minimum withdrawal: ₦5,000 → ₦4,000, starting immediately',
    'Minimum booking (collab) amount: ₦20,000 → ₦15,000, from 2027-01-13',
  ])
})

Deno.test('messageFor: every server refusal has a plain-English message; unknown → nothing changed', () => {
  assertEquals(messageFor({ error: 'forbidden' }), 'Only admins can change minimum amounts.')
  assert(messageFor({ error: 'changed_since_loaded' }).includes('Someone changed'))
  assertEquals(messageFor({ error: 'amount_out_of_range', kind: 'withdrawal', min: 1000, max: 100000 }), 'Minimum withdrawal must be between ₦1,000 and ₦100,000.')
  assert(messageFor({ error: 'notice_required', kind: 'booking', notice_days: 30, earliest: '2027-01-13' }).includes('30 days’ notice'))
  assert(messageFor({ error: 'creator_rate_below_booking', at: '2027-01-12T23:00:00Z', booking: 25000, creator_rate: 20000 }).includes('booking ₦25,000, creator rate ₦20,000'))
  for (const e of ['unauthorized', 'session_expired', 'whole_naira_only', 'invalid_amount', 'start_in_past', 'start_too_far',
    'invalid_start_date', 'already_scheduled_that_day', 'no_change', 'reason_required', 'already_started', 'already_cancelled',
    'change_not_found', 'invalid_changes']) {
    assert(!messageFor({ error: e }).startsWith('Something went wrong'), e)
  }
  assertEquals(messageFor({ error: 'database_error' }), 'Something went wrong. Nothing was changed. Please try again.')
  assertEquals(messageFor(null), 'Something went wrong. Nothing was changed. Please try again.')
})

Deno.test('limits match the database (migration 20261219000000)', () => {
  assertEquals(DEFAULT_LIMITS, {
    booking: { min: 5000, max: 1000000, notice_days: 30 }, creator_rate: { min: 5000, max: 1000000, notice_days: 0 },
    withdrawal: { min: 1000, max: 100000, notice_days: 0 }, max_days_ahead: 366,
  })
})

Deno.test('wiring: the screen only talks to admin-platform-minimums, sends the admin token, never writes settings', async () => {
  const src = await Deno.readTextFile(new URL('../../src/components/admin/MinimumAmountsPanel.jsx', import.meta.url))
  const invokes = [...src.matchAll(/functions\.invoke\(\s*["']([^"']+)["']/g)].map((m) => m[1])
  assertEquals(invokes, ['admin-platform-minimums'])
  assert(src.includes('"x-admin-token": getAdminToken()'))
  for (const bad of ['site_settings', 'adminDb', 'admin_email', 'min_collab_amount']) assert(!src.includes(bad), bad)
  const panel = await Deno.readTextFile(new URL('../../src/pages/admin/AdminPanel.jsx', import.meta.url))
  assert(panel.includes('"minimums":       () => <MinimumAmountsPanel'))
  assert(/id: "minimums",\s+label: "Minimum Amounts"/.test(panel))
})
