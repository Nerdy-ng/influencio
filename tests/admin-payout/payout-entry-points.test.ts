// Withdrawal policy: creators are paid only from an approved withdrawal request in the Payout Queue.
// Static guard over the website source:
//   deno test --allow-read tests/admin-payout/payout-entry-points.test.ts
import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts'

const root = new URL('../../src/', import.meta.url)
async function* files(dir: URL): AsyncGenerator<URL> {
  for await (const e of Deno.readDir(dir)) {
    const u = new URL(e.name + (e.isDirectory ? '/' : ''), dir)
    if (e.isDirectory) yield* files(u)
    else if (/\.(jsx?|tsx?)$/.test(e.name)) yield u
  }
}
const code = async (u: URL) => (await Deno.readTextFile(u)).split('\n').filter((l) => !l.trim().startsWith('//')).join('\n')
const rel = (u: URL) => u.pathname.slice(root.pathname.length)

Deno.test('no website code calls the retired payout-transfer function', async () => {
  const hits: string[] = []
  for await (const f of files(root)) if ((await code(f)).includes("'payout-transfer'") || (await code(f)).includes('"payout-transfer"')) hits.push(rel(f))
  assertEquals(hits, [])
})

Deno.test('rubies-payout is invoked only by the Payout Queue (PayoutApprovalPanel)', async () => {
  const hits: string[] = []
  for await (const f of files(root)) if (/functions\.invoke\(\s*['"]rubies-payout['"]/.test(await code(f))) hits.push(rel(f))
  assertEquals(hits, ['components/admin/PayoutApprovalPanel.jsx'])
})

Deno.test('AdminPanel has no direct payout handler', async () => {
  const src = await code(new URL('pages/admin/AdminPanel.jsx', root))
  for (const needle of ['triggerPayout', 'payoutTarget', 'target_profile_id']) assert(!src.includes(needle), needle)
})
