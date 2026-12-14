// Sign-in and record checks for the Phyllo and waitlist endpoints. No network: every outside call is faked.
//   node --test tests/endpoint-checks/endpoints.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { createHandler as accountData } from '../../api/phyllo-account-data.js'
import { createHandler as sdkToken } from '../../api/phyllo-sdk-token.js'
import { createHandler as createUser } from '../../api/phyllo-create-user.js'
import { createHandler as welcome } from '../../waitlist/api/send-waitlist-email.js'
import { createHandler as removeContact } from '../../waitlist/api/delete-waitlist-contact.js'
import { safeFirstName } from '../../waitlist/api/_lib/waitlistGuards.js'

const ME = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const MY_PHYLLO = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const THEIR_PHYLLO = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const MY_ACCOUNT = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const THEIR_ACCOUNT = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'

const ENV = {
  SUPABASE_URL: 'https://db.test', SUPABASE_ANON_KEY: 'anon-test', SUPABASE_SERVICE_ROLE_KEY: 'svc-test',
  PHYLLO_CLIENT_ID: 'id', PHYLLO_CLIENT_SECRET: 'secret', RESEND_API_KEY: 're-test',
}

function json(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => body }
}

// Fake outside world: Supabase Auth, the waitlist table, Phyllo and Resend. Records every call.
function world({ waitlist = [] } = {}) {
  const calls = []
  const fetchImpl = async (url, init = {}) => {
    const u = String(url)
    calls.push({ url: u, method: init.method || 'GET', body: init.body ? JSON.parse(init.body) : null })
    if (u === 'https://db.test/auth/v1/user') {
      return init.headers?.Authorization === 'Bearer good-token' ? json(200, { id: ME, email: 'me@example.com' }) : json(401, {})
    }
    if (u.startsWith('https://db.test/rest/v1/waitlist?')) {
      if (init.headers?.apikey !== 'svc-test') return json(401, {})
      const email = decodeURIComponent(u.match(/email=eq\.([^&]+)/)[1])
      return json(200, waitlist.filter((r) => r.email === email).slice(0, 1))
    }
    if (u.startsWith('https://api.staging.getphyllo.com')) {
      const p = u.slice('https://api.staging.getphyllo.com'.length)
      if (p === `/v1/users/${MY_PHYLLO}`) return json(200, { id: MY_PHYLLO, external_id: ME })
      if (p === `/v1/users/${THEIR_PHYLLO}`) return json(200, { id: THEIR_PHYLLO, external_id: OTHER })
      if (p === `/v1/accounts/${MY_ACCOUNT}`) return json(200, { id: MY_ACCOUNT, user: { id: MY_PHYLLO } })
      if (p === `/v1/accounts/${THEIR_ACCOUNT}`) return json(200, { id: THEIR_ACCOUNT, user: { id: THEIR_PHYLLO } })
      if (p.startsWith('/v1/profiles?')) return json(200, { data: [{ username: 'me', follower_count: 1200 }] })
      if (p.startsWith('/v1/social/analytics/1d?')) return json(200, { data: [{ engagement_rate: 0.05 }] })
      if (p === '/v1/sdk-tokens') return json(201, { sdk_token: 'tok', expires_at: 'later' })
      if (p === '/v1/users' && init.method === 'POST') return json(201, { id: MY_PHYLLO, external_id: JSON.parse(init.body).external_id })
      return json(404, {})
    }
    if (u.startsWith('https://api.resend.com/audiences/') && (init.method || 'GET') === 'GET') {
      return json(200, { data: [{ id: 'contact-1', email: 'gone@example.com' }] })
    }
    if (u.startsWith('https://api.resend.com/')) return json(200, { id: 'email-1' })
    return json(404, {})
  }
  return { calls, fetchImpl, phylloData: () => calls.filter((c) => /\/v1\/(profiles|social|sdk-tokens)/.test(c.url) || (c.url.endsWith('/v1/users') && c.method === 'POST')), resend: () => calls.filter((c) => c.url.startsWith('https://api.resend.com/')) }
}

async function call(handler, { method = 'GET', token, query, body } = {}) {
  const res = { statusCode: 200, body: undefined, headers: {} }
  res.status = (c) => { res.statusCode = c; return res }
  res.json = (b) => { res.body = b; return res }
  res.end = () => res
  res.setHeader = (k, v) => { res.headers[k] = v }
  await handler({ method, headers: token ? { authorization: `Bearer ${token}` } : {}, query: query || {}, body }, res)
  return res
}

// ---- Social stats (Phyllo) ----

test('account data: refused without sign-in, and nothing is asked of Phyllo', async () => {
  const w = world()
  const r = await call(accountData({ fetchImpl: w.fetchImpl, env: ENV }), { query: { user_id: MY_PHYLLO, account_id: MY_ACCOUNT } })
  assert.equal(r.statusCode, 401)
  assert.equal(w.calls.some((c) => c.url.includes('getphyllo')), false)
})

test("account data: refused for another creator's Phyllo user", async () => {
  const w = world()
  const r = await call(accountData({ fetchImpl: w.fetchImpl, env: ENV }), { token: 'good-token', query: { user_id: THEIR_PHYLLO, account_id: THEIR_ACCOUNT } })
  assert.equal(r.statusCode, 403)
  assert.equal(w.phylloData().length, 0)
})

test("account data: refused for an account that isn't the caller's", async () => {
  const w = world()
  const r = await call(accountData({ fetchImpl: w.fetchImpl, env: ENV }), { token: 'good-token', query: { user_id: MY_PHYLLO, account_id: THEIR_ACCOUNT } })
  assert.equal(r.statusCode, 403)
  assert.equal(w.phylloData().length, 0)
})

test('account data: malformed ids are refused before any Phyllo call', async () => {
  const w = world()
  const r = await call(accountData({ fetchImpl: w.fetchImpl, env: ENV }), { token: 'good-token', query: { user_id: `${MY_PHYLLO}&x=1`, account_id: MY_ACCOUNT } })
  assert.equal(r.statusCode, 400)
  assert.equal(w.calls.some((c) => c.url.includes('getphyllo')), false)
})

test("account data: the creator's own account works", async () => {
  const w = world()
  const r = await call(accountData({ fetchImpl: w.fetchImpl, env: ENV }), { token: 'good-token', query: { user_id: MY_PHYLLO, account_id: MY_ACCOUNT } })
  assert.equal(r.statusCode, 200)
  assert.equal(r.body.followers, 1200)
  assert.equal(r.body.engagement_rate, 0.05)
})

test('account data: missing Phyllo keys fail closed', async () => {
  const w = world()
  const env = { ...ENV, PHYLLO_CLIENT_SECRET: '' }
  const r = await call(accountData({ fetchImpl: w.fetchImpl, env }), { token: 'good-token', query: { user_id: MY_PHYLLO, account_id: MY_ACCOUNT } })
  assert.equal(r.statusCode, 503)
})

test('connect token: refused without sign-in and for another creator; own works with allowed products only', async () => {
  const w = world()
  const h = sdkToken({ fetchImpl: w.fetchImpl, env: ENV })
  assert.equal((await call(h, { method: 'POST', body: { phyllo_user_id: MY_PHYLLO } })).statusCode, 401)
  assert.equal((await call(h, { method: 'POST', token: 'good-token', body: { phyllo_user_id: THEIR_PHYLLO } })).statusCode, 403)
  assert.equal(w.phylloData().length, 0)
  const ok = await call(h, { method: 'POST', token: 'good-token', body: { phyllo_user_id: MY_PHYLLO, products: ['IDENTITY', 'INCOME'] } })
  assert.equal(ok.statusCode, 200)
  assert.equal(ok.body.sdk_token, 'tok')
  assert.deepEqual(w.phylloData()[0].body.products, ['IDENTITY'])
})

test("create user: refused without sign-in or for someone else's id; otherwise always the caller's own id", async () => {
  const w = world()
  const h = createUser({ fetchImpl: w.fetchImpl, env: ENV })
  assert.equal((await call(h, { method: 'POST', body: { user_id: ME } })).statusCode, 401)
  assert.equal((await call(h, { method: 'POST', token: 'good-token', body: { user_id: OTHER } })).statusCode, 403)
  assert.equal(w.phylloData().length, 0)
  const ok = await call(h, { method: 'POST', token: 'good-token', body: { user_id: ME, name: 'x'.repeat(200) } })
  assert.equal(ok.statusCode, 200)
  const sent = w.phylloData()[0].body
  assert.equal(sent.external_id, ME)
  assert.equal(sent.name.length, 80)
})

test('website: every Phyllo call sends the sign-in token, and nothing calls the endpoints directly', () => {
  const lib = readFileSync(new URL('../../src/lib/phyllo.js', import.meta.url), 'utf8')
  for (const ep of ['phyllo-create-user', 'phyllo-sdk-token', 'phyllo-account-data']) {
    const at = lib.indexOf(`/api/${ep}`)
    assert.ok(at > 0, ep)
    assert.match(lib.slice(at, at + 260), /authHeaders\(\)/, `${ep} sends the token`)
  }
  const dash = readFileSync(new URL('../../src/pages/TalentDashboard.jsx', import.meta.url), 'utf8')
  assert.equal(dash.includes('/api/phyllo'), false)
})

// ---- Waitlist welcome email ----

const recent = () => new Date(Date.now() - 60 * 1000).toISOString()

test('welcome email: refused when the waitlist cannot be checked (no server key), nothing sent', async () => {
  const w = world({ waitlist: [{ email: 'new@example.com', name: 'Ada', role: 'creator', created_at: recent() }] })
  const env = { ...ENV, SUPABASE_SERVICE_ROLE_KEY: '' }
  const r = await call(welcome({ fetchImpl: w.fetchImpl, env }), { method: 'POST', body: { email: 'new@example.com' } })
  assert.equal(r.statusCode, 503)
  assert.equal(w.resend().length, 0)
})

test('welcome email: refused for an address not on the waitlist, nothing sent', async () => {
  const w = world()
  const r = await call(welcome({ fetchImpl: w.fetchImpl, env: ENV }), { method: 'POST', body: { email: 'stranger@example.com', name: 'X' } })
  assert.equal(r.statusCode, 404)
  assert.equal(w.resend().length, 0)
})

test('welcome email: refused for a sign-up older than 15 minutes', async () => {
  const w = world({ waitlist: [{ email: 'old@example.com', name: 'Ada', role: 'brand', created_at: '2026-07-01T00:00:00Z' }] })
  const r = await call(welcome({ fetchImpl: w.fetchImpl, env: ENV }), { method: 'POST', body: { email: 'old@example.com' } })
  assert.equal(r.statusCode, 404)
  assert.equal(w.resend().length, 0)
})

test('welcome email: a fresh sign-up gets it, using the stored name; markup in names is escaped', async () => {
  const w = world({ waitlist: [{ email: 'new@example.com', name: '<b>Ada</b> Lovelace', role: 'creator', industry: '<i>Tech</i>', created_at: recent() }] })
  const r = await call(welcome({ fetchImpl: w.fetchImpl, env: ENV }), { method: 'POST', body: { email: ' New@Example.com ', name: 'Click http://spam.example' } })
  assert.equal(r.statusCode, 200)
  const emails = w.resend().filter((c) => c.url === 'https://api.resend.com/emails')
  assert.equal(emails.length, 2)
  const toUser = emails.find((c) => c.body.to[0] === 'new@example.com')
  assert.ok(toUser)
  assert.equal(toUser.body.subject, 'Welcome to Brandior, there!')
  assert.equal(toUser.body.html.includes('spam.example'), false)
  const toAdmin = emails.find((c) => c.body.to[0] !== 'new@example.com')
  assert.equal(toAdmin.body.html.includes('<b>Ada</b>'), false)
  assert.ok(toAdmin.body.html.includes('&lt;b&gt;Ada&lt;/b&gt;'))
  assert.equal(toAdmin.body.html.includes('<i>Tech</i>'), false)
})

test('welcome email: invalid address refused', async () => {
  const w = world()
  const r = await call(welcome({ fetchImpl: w.fetchImpl, env: ENV }), { method: 'POST', body: { email: 'not-an-email' } })
  assert.equal(r.statusCode, 400)
})

test('first name: letters only, else "there"', () => {
  assert.equal(safeFirstName('Adaeze Okafor'), 'Adaeze')
  assert.equal(safeFirstName("O'Neil"), "O'Neil")
  assert.equal(safeFirstName('<script>'), 'there')
  assert.equal(safeFirstName('http://x.y'), 'there')
  assert.equal(safeFirstName(''), 'there')
})

// ---- Mailing-list removal (database webhook) ----

test('mailing-list removal: refused while the address is still on the waitlist', async () => {
  const w = world({ waitlist: [{ email: 'member@example.com', name: 'A', role: 'creator', created_at: recent() }] })
  const r = await call(removeContact({ fetchImpl: w.fetchImpl, env: ENV }), { method: 'POST', body: { type: 'DELETE', old_record: { email: 'member@example.com', role: 'creator' } } })
  assert.equal(r.statusCode, 409)
  assert.equal(w.resend().length, 0)
})

test('mailing-list removal: works for an address really removed from the waitlist', async () => {
  const w = world()
  const r = await call(removeContact({ fetchImpl: w.fetchImpl, env: ENV }), { method: 'POST', body: { type: 'DELETE', old_record: { email: 'gone@example.com', role: 'brand' } } })
  assert.equal(r.statusCode, 200)
  assert.equal(w.resend().filter((c) => c.method === 'DELETE').length, 1)
})

test('mailing-list removal: fails closed without the server key; non-delete events are skipped', async () => {
  const w = world()
  const env = { ...ENV, SUPABASE_SERVICE_ROLE_KEY: '' }
  const h = removeContact({ fetchImpl: w.fetchImpl, env })
  assert.equal((await call(h, { method: 'POST', body: { type: 'DELETE', old_record: { email: 'gone@example.com' } } })).statusCode, 503)
  assert.equal((await call(h, { method: 'POST', body: { type: 'INSERT', record: {} } })).statusCode, 200)
  assert.equal(w.resend().length, 0)
})

// ---- Bulk send ----

test('bulk send: refused when no secret is configured', async () => {
  const saved = process.env.SEND_SECRET
  delete process.env.SEND_SECRET
  try {
    const { default: sallah } = await import('../../waitlist/api/send-sallah.js')
    const r = await call(sallah, { method: 'POST', body: { test_email: 'x@example.com' } })
    assert.equal(r.statusCode, 401)
  } finally {
    if (saved !== undefined) process.env.SEND_SECRET = saved
  }
})
