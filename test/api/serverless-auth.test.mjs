// Server-side authentication of the Vercel serverless functions api/analyze-dispute and api/send-welcome-email.
// No network: every outbound call goes to a recorded fake. Run: node --test test/api/serverless-auth.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHandler as analyzeHandler, DISPUTE_ROLES } from '../../api/analyze-dispute.js'
import { createHandler as welcomeHandler, escapeHtml } from '../../api/send-welcome-email.js'

const TOKEN = '11111111-2222-4333-8444-555555555555'
const DISPUTE = '66666666-7777-4888-9999-000000000000'
const ENV = { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'svc', SUPABASE_ANON_KEY: 'anon', ANTHROPIC_API_KEY: 'ak', RESEND_API_KEY: 'rk' }

function res() {
  const r = { statusCode: 200, body: undefined, headers: {} }
  r.setHeader = (k, v) => { r.headers[k] = v }
  r.status = (c) => { r.statusCode = c; return r }
  r.json = (b) => { r.body = b; return r }
  r.end = () => r
  return r
}
const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) })

// Fake fetch: admin session / admin_users lookups, Supabase Auth user, Anthropic and Resend; records every call.
function fakeFetch({ session = { email: 'a@brandior.test', revoked_at: null, last_active_at: new Date().toISOString() }, adminRow = { role: 'admin', status: 'Active', name: 'A' }, user = null } = {}) {
  const calls = []
  const fn = async (url, init = {}) => {
    calls.push({ url: String(url), init })
    const u = String(url)
    if (u.includes('/rest/v1/admin_sessions')) return json(session ? [session] : [])
    if (u.includes('/rest/v1/admin_users')) return json(adminRow ? [adminRow] : [])
    if (u.endsWith('/auth/v1/user')) return user ? json(user) : json({ message: 'invalid' }, 401)
    if (u.includes('api.anthropic.com')) return json({ content: [{ text: '{"summary":"s","recommendation":"r","confidence":0.5,"reasoning":"x"}' }] })
    if (u.includes('api.resend.com')) return json({ id: 'email-1' })
    return json({}, 404)
  }
  return { fn, calls, external: () => calls.filter(c => /anthropic|resend/.test(c.url)) }
}

// Supabase client double: counts every table access.
function fakeSupabase() {
  const touched = []
  const q = (table) => {
    const chain = { select: () => chain, eq: () => chain, order: () => chain, update: () => { touched.push(`update:${table}`); return chain },
      single: async () => ({ data: table === 'disputes' ? { id: DISPUTE, brand_id: 'b', talent_id: 't', collab_id: null } : null, error: null }),
      maybeSingle: async () => ({ data: null, error: null }),
      then: (ok) => Promise.resolve({ data: [], error: null }).then(ok) }
    touched.push(`read:${table}`)
    return chain
  }
  return { touched, client: { from: q } }
}

const post = (headers = {}, body = {}) => ({ method: 'POST', headers, body })

// ── analyze-dispute ─────────────────────────────────────────────────────────────
test('analyze-dispute: no admin token → 401; no database, Anthropic or other call', async () => {
  const f = fakeFetch(), sb = fakeSupabase(), r = res()
  await analyzeHandler({ env: ENV, fetchFn: f.fn, createSupabase: () => sb.client })(post({}, { disputeId: DISPUTE }), r)
  assert.equal(r.statusCode, 401)
  assert.deepEqual([f.calls.length, sb.touched.length], [0, 0])
})

for (const [label, opts, code] of [
  ['revoked session', { session: { email: 'a@x', revoked_at: new Date().toISOString(), last_active_at: new Date().toISOString() } }, 401],
  ['session idle > 8 h', { session: { email: 'a@x', revoked_at: null, last_active_at: new Date(Date.now() - 9 * 3600e3).toISOString() } }, 401],
  ['unknown session', { session: null }, 401],
  ['staff', { adminRow: { role: 'staff', status: 'Active' } }, 403],
  ['super admin (not a dispute role, as admin-dispute-resolve)', { adminRow: { role: 'Super Admin', status: 'Active' } }, 403],
  ['suspended admin', { adminRow: { role: 'admin', status: 'Suspended' } }, 403],
  ['removed from admin_users', { adminRow: null }, 403],
]) {
  test(`analyze-dispute: ${label} → ${code}; dispute never read, nothing sent to Anthropic`, async () => {
    const f = fakeFetch(opts), sb = fakeSupabase(), r = res()
    await analyzeHandler({ env: ENV, fetchFn: f.fn, createSupabase: () => sb.client })(post({ 'x-admin-token': TOKEN }, { disputeId: DISPUTE }), r)
    assert.equal(r.statusCode, code)
    assert.deepEqual([sb.touched.length, f.external().length], [0, 0])
  })
}

test('analyze-dispute: service key not configured → 503 (fails closed, no crash at import)', async () => {
  const f = fakeFetch(), sb = fakeSupabase(), r = res()
  await analyzeHandler({ env: { ...ENV, SUPABASE_SERVICE_ROLE_KEY: undefined }, fetchFn: f.fn, createSupabase: () => sb.client })(post({ 'x-admin-token': TOKEN }, { disputeId: DISPUTE }), r)
  assert.equal(r.statusCode, 503)
  assert.equal(sb.touched.length, 0)
})

test('analyze-dispute: authorized admin with an invalid dispute id → 400, nothing read', async () => {
  const f = fakeFetch(), sb = fakeSupabase(), r = res()
  await analyzeHandler({ env: ENV, fetchFn: f.fn, createSupabase: () => sb.client })(post({ 'x-admin-token': TOKEN }, { disputeId: "x' or 1=1" }), r)
  assert.equal(r.statusCode, 400)
  assert.equal(sb.touched.length, 0)
})

for (const role of ['admin', 'Manager']) {
  test(`analyze-dispute: current, active ${role} → analysis runs and is stored`, async () => {
    const f = fakeFetch({ adminRow: { role, status: 'Active', name: 'A' } }), sb = fakeSupabase(), r = res()
    await analyzeHandler({ env: ENV, fetchFn: f.fn, createSupabase: () => sb.client })(post({ 'x-admin-token': TOKEN }, { disputeId: DISPUTE }), r)
    assert.equal(r.statusCode, 200)
    assert.ok(sb.touched.includes('update:disputes'))
    assert.equal(f.external().length, 1)
  })
}

test('analyze-dispute: dispute roles are exactly admin and manager', () => {
  assert.deepEqual([...DISPUTE_ROLES].sort(), ['admin', 'manager'])
})

// ── send-welcome-email ──────────────────────────────────────────────────────────
const NOW = Date.parse('2026-12-05T10:00:00Z')
const newUser = { id: 'u1', email: 'new@user.test', email_confirmed_at: '2026-12-05T09:00:00Z', created_at: '2026-12-05T09:00:00Z' }

test('send-welcome-email: no session → 401; nothing sent', async () => {
  const f = fakeFetch(), r = res()
  await welcomeHandler({ env: ENV, fetchFn: f.fn, now: () => NOW })(post({}, { email: 'victim@example.com', name: 'X', role: 'brand' }), r)
  assert.equal(r.statusCode, 401)
  assert.equal(f.external().length, 0)
})

test('send-welcome-email: invalid token → 401; nothing sent', async () => {
  const f = fakeFetch({ user: null }), r = res()
  await welcomeHandler({ env: ENV, fetchFn: f.fn, now: () => NOW })(post({ authorization: 'Bearer forged' }, { role: 'brand' }), r)
  assert.equal(r.statusCode, 401)
  assert.equal(f.external().length, 0)
})

test('send-welcome-email: sends only to the signed-in user\'s own address; a body address is ignored', async () => {
  const f = fakeFetch({ user: newUser }), r = res()
  await welcomeHandler({ env: ENV, fetchFn: f.fn, now: () => NOW })(post({ authorization: 'Bearer good' }, { email: 'victim@example.com', name: 'Ada Lovelace', role: 'talent' }), r)
  assert.equal(r.statusCode, 200)
  const sent = JSON.parse(f.external()[0].init.body)
  assert.deepEqual(sent.to, ['new@user.test'])
})

test('send-welcome-email: name is HTML-escaped (no markup injection into the email)', async () => {
  const f = fakeFetch({ user: newUser }), r = res()
  await welcomeHandler({ env: ENV, fetchFn: f.fn, now: () => NOW })(post({ authorization: 'Bearer good' }, { name: '<a href="https://evil.test">Click</a>', role: 'brand' }), r)
  const sent = JSON.parse(f.external()[0].init.body)
  assert.ok(!sent.html.includes('<a href="https://evil.test">'))
  assert.equal(escapeHtml('<b>"x"&\'y\'</b>'), '&lt;b&gt;&quot;x&quot;&amp;&#39;y&#39;&lt;/b&gt;')
})

test('send-welcome-email: account older than 24 hours → 409; nothing sent (not a reusable mailer)', async () => {
  const f = fakeFetch({ user: { ...newUser, created_at: '2026-12-01T09:00:00Z' } }), r = res()
  await welcomeHandler({ env: ENV, fetchFn: f.fn, now: () => NOW })(post({ authorization: 'Bearer good' }, { role: 'brand' }), r)
  assert.equal(r.statusCode, 409)
  assert.equal(f.external().length, 0)
})

test('send-welcome-email: unconfirmed email address → 403; nothing sent', async () => {
  const f = fakeFetch({ user: { ...newUser, email_confirmed_at: null } }), r = res()
  await welcomeHandler({ env: ENV, fetchFn: f.fn, now: () => NOW })(post({ authorization: 'Bearer good' }, { role: 'brand' }), r)
  assert.equal(r.statusCode, 403)
  assert.equal(f.external().length, 0)
})

test('send-welcome-email: invalid role → 400; missing configuration → 503', async () => {
  let f = fakeFetch({ user: newUser }), r = res()
  await welcomeHandler({ env: ENV, fetchFn: f.fn, now: () => NOW })(post({ authorization: 'Bearer good' }, { role: 'admin' }), r)
  assert.equal(r.statusCode, 400)
  f = fakeFetch({ user: newUser }); r = res()
  await welcomeHandler({ env: { ...ENV, RESEND_API_KEY: undefined }, fetchFn: f.fn, now: () => NOW })(post({ authorization: 'Bearer good' }, { role: 'brand' }), r)
  assert.equal(r.statusCode, 503)
  assert.equal(f.calls.length, 0)
})
