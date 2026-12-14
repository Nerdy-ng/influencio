// Stage 0 of admin-set minimums: the admin panel can no longer change minimum amounts.
//   deno test --allow-read tests/admin-minimums/minimums-locked.test.ts
import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts'
import { keepStoredMinimums, MINIMUM_KEYS } from '../../src/lib/lockedMinimums.js'

const root = new URL('../../src/', import.meta.url)
const code = async (p: string) => (await Deno.readTextFile(new URL(p, root))).split('\n').filter((l) => !l.trim().startsWith('//')).join('\n')

Deno.test('keepStoredMinimums: minimum keys come from the stored config, never from the form', () => {
  const stored = { min_collab_amount: 20000, min_creator_rate: 20000, min_withdrawal: 5000, platform_commission_pct: 10 }
  const form = { min_collab_amount: 1, min_creator_rate: 0, min_withdrawal: 999999, platform_commission_pct: 12, niche_categories: ['A'] }
  assertEquals(keepStoredMinimums(form, stored),
    { min_collab_amount: 20000, min_creator_rate: 20000, min_withdrawal: 5000, platform_commission_pct: 12, niche_categories: ['A'] })
})

Deno.test('keepStoredMinimums: a key not stored is not added; other fields untouched; inputs not mutated', () => {
  const stored = { min_collab_amount: 20000 }
  const form = { min_creator_rate: 1, min_withdrawal: 2, support_email: 'x@y' }
  const out = keepStoredMinimums(form, stored)
  assertEquals(out, { min_collab_amount: 20000, support_email: 'x@y' })
  assertEquals(form, { min_creator_rate: 1, min_withdrawal: 2, support_email: 'x@y' })
  assertEquals(keepStoredMinimums({ a: 1 }, null), { a: 1 })
  assertEquals(MINIMUM_KEYS, ['min_collab_amount', 'min_creator_rate', 'min_withdrawal'])
})

Deno.test('Payment Configuration: no minimum input, the save keeps the stored minimums', async () => {
  const src = await code('components/admin/PaymentConfigPanel.jsx')
  for (const k of MINIMUM_KEYS) assert(!src.includes(k), `PaymentConfigPanel still mentions ${k}`)
  assert(/keepStoredMinimums\(\{[\s\S]*\}, current\)/.test(src), 'save must pass through keepStoredMinimums(…, current)')
  assert(src.includes('data-testid="minimums-locked-note"'))
})

Deno.test('Admin Panel app config: minimum creator rate is not editable, the save keeps the stored minimums', async () => {
  const src = await code('pages/admin/AdminPanel.jsx')
  assert(!/min_creator_rate:\s*parseInt/.test(src), 'creator-rate input still writes min_creator_rate')
  assert(src.includes('data-testid="min-creator-rate-locked"'))
  assert(/keepStoredMinimums\(appConfig, storedCfg\)/.test(src))
  assert(/JSON\.stringify\(toSave\)/.test(src) && !/rows: \[\{ key: 'app_config', value: JSON\.stringify\(appConfig\)/.test(src))
})

Deno.test('no other website code writes the app_config minimum keys', async () => {
  const hits: string[] = []
  async function walk(dir: URL) {
    for await (const e of Deno.readDir(dir)) {
      const u = new URL(e.name + (e.isDirectory ? '/' : ''), dir)
      if (e.isDirectory) await walk(u)
      else if (/\.(jsx?|tsx?)$/.test(e.name)) {
        const src = (await Deno.readTextFile(u)).split('\n').filter((l) => !l.trim().startsWith('//')).join('\n')
        if (MINIMUM_KEYS.some((k) => new RegExp(`${k}\\s*:`).test(src))) hits.push(u.pathname.slice(root.pathname.length))
      }
    }
  }
  await walk(root)
  // AdminPanel keeps min_creator_rate in its DEFAULT_APP_CONFIG (display only; the save replaces it with the stored value)
  assertEquals(hits.sort(), ['pages/admin/AdminPanel.jsx'])
})
