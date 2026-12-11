// Website withdrawal-only KYC journey — runs the REAL website module src/lib/withdrawalVerification.js against an
// ISOLATED PostgREST whose withdrawal/KYC functions are byte-identical to live (never production).
// The module's `./supabase` import is remapped (import map) to a stub that forwards to a per-user PostgREST client.
import { PostgrestClient } from 'https://esm.sh/@supabase/postgrest-js@1.15.8'
import { assert, assertEquals, assertMatch } from 'https://deno.land/std@0.224.0/assert/mod.ts'
import { requestWithdrawal, getWithdrawalVerificationStatus, notEligibleMessage } from 'WEBLIB'

const REST = Deno.env.get('ISO_REST')!
const SECRET = Deno.env.get('ISO_JWT_SECRET')!
const PG = (Deno.env.get('ISO_PG') ?? '').split(' ')
const run = crypto.randomUUID().slice(0, 8)

async function sql(q: string): Promise<string> {
  const out = await new Deno.Command('psql', { args: [...PG, '-tAq', '-v', 'ON_ERROR_STOP=1', '-c', q], env: { PGPASSWORD: 'localtestonly' } }).output()
  if (!out.success) throw new Error(new TextDecoder().decode(out.stderr))
  return new TextDecoder().decode(out.stdout).trim()
}
const b64u = (b: Uint8Array | string) => btoa(typeof b === 'string' ? b : String.fromCharCode(...b)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
async function jwt(sub: string | null): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  const body = sub ? { sub, role: 'authenticated', aud: 'authenticated', iat: now, exp: now + 600 } : { role: 'anon', iat: now, exp: now + 600 }
  const data = `${b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${b64u(JSON.stringify(body))}`
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return `${data}.${b64u(new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data))))}`
}
async function as(sub: string | null) {
  (globalThis as any).__sb = new PostgrestClient(REST, { headers: { Authorization: `Bearer ${await jwt(sub)}` } })
}
const canStart = (u: string, stage: string | null) =>
  sql(`select public.creator_can_start_verification('${u}', ${stage ? `'${stage}'` : 'null'})`)
const requests = (u: string) => sql(`select count(*) from public.creator_withdrawal_requests where creator_id='${u}'`)

// ── seed (unique ids per run) ──────────────────────────────────────────────────────────────────────────────────
const id = (n: number) => `${run}-0000-4000-8000-${String(n).padStart(12, '0')}`
const U = { brand: id(1), none: id(2), hold: id(3), ready: id(4), restricted: id(5), suspended: id(6), verified: id(7), lower: id(8) }
async function user(u: string, meta: string, role: string) {
  await sql(`insert into auth.users(id, email, raw_user_meta_data) values ('${u}', '${u.slice(0, 8)}-${u.slice(-2)}@journey.test', '${meta}')`)
  await sql(`insert into public.profiles(id, role) values ('${u}', '${role}') on conflict (id) do update set role = excluded.role`)
}
async function earning(u: string, availableAt: string) {
  await sql(`insert into public.rubies_transactions(id, user_id, type, amount, status, available_at, reference)
             values (gen_random_uuid(), '${u}', 'escrow_release', 20000, 'held', ${availableAt}, 'journey-${run}-' || gen_random_uuid())`)
}
await user(U.brand, '{"role":"brand","brand_name":"J Brand"}', 'Brand')
await earning(U.brand, `now() - interval '1 day'`)                         // even with money on record, a brand never verifies
await user(U.none, '{"role":"creator","full_name":"J None"}', 'Talent')
await user(U.hold, '{"role":"creator","full_name":"J Hold"}', 'Talent')
await earning(U.hold, `now() + interval '3 days'`)
await user(U.ready, '{"role":"creator","full_name":"J Ready"}', 'Talent')
await earning(U.ready, `now() - interval '1 day'`)
await user(U.restricted, '{"role":"creator","full_name":"J Restr"}', 'Talent')
await earning(U.restricted, `now() - interval '1 day'`)
await sql(`update public.profiles set restrictions = '{"wallet":true}' where id = '${U.restricted}'`)
await user(U.suspended, '{"role":"creator","full_name":"J Susp"}', 'Talent')
await earning(U.suspended, `now() - interval '1 day'`)
await sql(`update public.profiles set status = 'suspended' where id = '${U.suspended}'`)
await user(U.verified, '{"role":"creator","full_name":"J Verified"}', 'Talent')
await earning(U.verified, `now() - interval '1 day'`)
for (const st of ['rubies_bvn', 'rubies_nin', 'identifyorg'])
  await sql(`insert into public.creator_verifications(user_id, stage, status, verified_at, expires_at) values ('${U.verified}', '${st}', 'verified', now() - interval '1 day', now() + interval '1 year')`)
await user(U.lower, '{"role":"creator","full_name":"J Lower"}', 'talent')
await earning(U.lower, `now() - interval '1 day'`)

const ids = Object.values(U).map(u => `'${u}'`).join(',')
const fp = () => sql(`select md5(coalesce(string_agg(t::text,'|' order by id),'')) from (select id, role, wallet_balance, rubies_account_number, identity_verified, status, restrictions from public.profiles where id in (${ids})) t`)
  .then(async p => p + ':' + await sql(`select md5(coalesce(string_agg(t::text,'|' order by user_id, stage),'')) from public.creator_verifications t where user_id in (${ids})`))
  .then(async p => p + ':' + await sql(`select md5(coalesce(string_agg(t::text,'|' order by id),'')) from (select id, user_id, amount, status, available_at from public.rubies_transactions where user_id in (${ids})) t`))
const before = await fp()

Deno.test('J01 brand presses Withdraw → error (not_creator), no request, cannot start any KYC stage', async () => {
  await as(U.brand)
  assertEquals((await requestWithdrawal()).state, 'error')
  assertEquals(await getWithdrawalVerificationStatus(), null)
  assertEquals(await requests(U.brand), '0')
  for (const s of [null, 'rubies_bvn', 'rubies_nin', 'identifyorg', 'wallet']) assertEquals(await canStart(U.brand, s), 'f')
})
Deno.test('J02 creator with no earnings → not_eligible/no_earnings, explanatory message, no request, KYC closed', async () => {
  await as(U.none)
  const r = await requestWithdrawal()
  assertEquals([r.state, r.reason], ['not_eligible', 'no_earnings'])
  assertMatch(notEligibleMessage(r), /don't have any earnings ready/)
  assertEquals(await requests(U.none), '0'); assertEquals(await canStart(U.none, 'rubies_bvn'), 'f')
})
Deno.test('J03 creator whose earnings are still in the 7-day hold → not_eligible/in_hold with date, KYC closed', async () => {
  await as(U.hold)
  const r = await requestWithdrawal()
  assertEquals([r.state, r.reason], ['not_eligible', 'in_hold']); assert(r.next_available_at)
  assertMatch(notEligibleMessage(r), /7-day security hold until \d{1,2} \w{3} \d{4}/)
  assertEquals(await requests(U.hold), '0'); assertEquals(await canStart(U.hold, 'rubies_bvn'), 'f')
})
Deno.test('J04 creator with earnings past the hold: KYC closed UNTIL Withdraw is pressed; then verification_required (7 days), BVN first', async () => {
  await as(U.ready)
  const s0 = await getWithdrawalVerificationStatus()
  assertEquals([s0.open_request, s0.can_verify, s0.verified], [false, false, false])          // status read never opens KYC
  assertEquals(await canStart(U.ready, 'rubies_bvn'), 'f')
  assertEquals(await requests(U.ready), '0')
  const r = await requestWithdrawal()
  assertEquals(r.state, 'verification_required'); assertEquals(r.next_stage, 'rubies_bvn')
  const days = (new Date(r.expires_at).getTime() - Date.now()) / 86400000
  assert(days > 6.9 && days <= 7, `expires in ${days} days`)
  assertEquals(await canStart(U.ready, 'rubies_bvn'), 't')
  assertEquals(await canStart(U.ready, 'rubies_nin'), 'f')                                       // stage order enforced
  assertEquals(await canStart(U.ready, 'identifyorg'), 'f')
  const s1 = await getWithdrawalVerificationStatus()
  assertEquals([s1.open_request, s1.can_verify], [true, true])
  const again = await requestWithdrawal()                                                        // repeated press reuses
  assertEquals([again.state, again.reused, again.request_id], ['verification_required', true, r.request_id])
  assertEquals(await requests(U.ready), '1')
})
Deno.test('J05 wallet-restricted creator → restricted, no request, KYC closed', async () => {
  await as(U.restricted)
  assertEquals((await requestWithdrawal()).state, 'restricted')
  assertEquals(await requests(U.restricted), '0'); assertEquals(await canStart(U.restricted, 'rubies_bvn'), 'f')
})
Deno.test('J06 suspended creator → restricted, no request, KYC closed', async () => {
  await as(U.suspended)
  assertEquals((await requestWithdrawal()).state, 'restricted')
  assertEquals(await requests(U.suspended), '0')
})
Deno.test('J07 fully verified creator (BVN + NIN + IdentifyOrg valid) → verified: straight to the withdraw form, no request, no paid check', async () => {
  await as(U.verified)
  assertEquals((await requestWithdrawal()).state, 'verified')
  assertEquals(await requests(U.verified), '0')
  assertEquals((await getWithdrawalVerificationStatus()).verified, true)
})
Deno.test("J08 lowercase 'talent' role is a creator too", async () => {
  await as(U.lower)
  assertEquals((await requestWithdrawal()).state, 'verification_required')
})
Deno.test('J09 signed-out visitor → error; RPC not executable by anon', async () => {
  await as(null)
  assertEquals((await requestWithdrawal()).state, 'error')
  assertEquals(await getWithdrawalVerificationStatus(), null)
})
Deno.test('J10 balances, verification records and earnings are unchanged by the whole journey', async () => {
  assertEquals(await fp(), before)
})
