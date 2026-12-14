// Account status (suspend / unsuspend / ban / delete) — website side.
//   deno test --allow-read tests/account-status/account-status.test.ts
import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts'
import {
  ACCOUNT_UNAVAILABLE_MESSAGE, ACTION_FOR_STATUS, accountBlockedInUrl, isAccountBlockedError,
  rememberAccountBlockedFromUrl, setAccountStatus, takeAccountBlocked,
} from '../../src/lib/accountStatus.js'

Deno.test('sign-in errors that mean a blocked account', () => {
  assert(isAccountBlockedError({ code: 'user_banned', message: 'User is banned' }))
  assert(isAccountBlockedError({ message: 'User is banned' }))
  assert(isAccountBlockedError({ error_code: 'user_banned' }))
  assert(!isAccountBlockedError({ code: 'invalid_credentials', message: 'Invalid login credentials' }))
  assert(!isAccountBlockedError(null))
  assertEquals(ACCOUNT_UNAVAILABLE_MESSAGE, 'This account is unavailable right now. Please contact support.')
})

Deno.test('Google sign-in return URL for a blocked account (query or hash)', () => {
  assert(accountBlockedInUrl('?error=access_denied&error_code=user_banned&error_description=User+is+banned', ''))
  assert(accountBlockedInUrl('', '#error=access_denied&error_code=user_banned'))
  assert(accountBlockedInUrl('', '#error=access_denied&error_description=User%20is%20banned'))
  assert(!accountBlockedInUrl('?code=abc', '#access_token=x&type=recovery'))
  assert(!accountBlockedInUrl('?error=access_denied&error_description=Unverified+email', ''))
})

Deno.test('the flag survives the redirect to /login and is shown once', () => {
  rememberAccountBlockedFromUrl({ search: '?error_code=user_banned', hash: '' } as Location)
  assert(takeAccountBlocked())
  assert(!takeAccountBlocked())
  rememberAccountBlockedFromUrl({ search: '', hash: '' } as Location)
  assert(!takeAccountBlocked())
})

Deno.test('each status maps to one admin-user-suspend action', () => {
  assertEquals(ACTION_FOR_STATUS, { active: 'unsuspend', suspended: 'suspend', banned: 'ban', deleted: 'delete' })
})

Deno.test('setAccountStatus: success, server refusal, transport error', async () => {
  const calls: unknown[] = []
  const stub = (result: unknown) => ({ functions: { invoke: (name: string, opts: unknown) => { calls.push([name, opts]); return Promise.resolve(result) } } })
  assertEquals(await setAccountStatus(stub({ data: { ok: true, status: 'suspended' }, error: null }), 'tok', 'u1', 'suspend'), { ok: true, status: 'suspended' })
  assertEquals(calls[0], ['admin-user-suspend', { body: { user_id: 'u1', action: 'suspend' }, headers: { 'x-admin-token': 'tok' } }])
  const refused = { data: null, error: { message: 'Edge Function returned a non-2xx status code', context: { json: () => Promise.resolve({ error: 'forbidden' }) } } }
  assertEquals(await setAccountStatus(stub(refused), 'tok', 'u1', 'ban'), { ok: false, message: 'forbidden' })
  assertEquals(await setAccountStatus(stub({ data: null, error: { message: 'Failed to fetch' } }), 'tok', 'u1', 'ban'), { ok: false, message: 'Failed to fetch' })
})

// ── static guards over the website source ─────────────────────────────────────────────────────────────────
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

Deno.test('no website code writes account status except through admin-user-suspend', async () => {
  const hits: string[] = []
  for await (const f of files(root)) {
    const src = await code(f)
    if (/adminUpdateProfile\([^)]*\{[^}]*\bstatus\s*:/.test(src)) hits.push(rel(f) + ' adminUpdateProfile(status)')
    if (/from\(\s*['"]profiles['"]\s*\)\s*\.\s*(update|upsert|insert)\(\s*\{[^}]*\bstatus\s*:/.test(src)) hits.push(rel(f) + ' profiles.update(status)')
    if (/fields\.status\s*=/.test(src)) hits.push(rel(f) + ' fields.status')
  }
  assertEquals(hits, [])
})

Deno.test('admin-user-suspend is invoked only from lib/accountStatus.js', async () => {
  const hits: string[] = []
  for await (const f of files(root)) if (/['"]admin-user-suspend['"]/.test(await code(f))) hits.push(rel(f))
  assertEquals(hits, ['lib/accountStatus.js'])
})
