// Drop-in replacement for `supabase.from(...)` inside the admin / manager / staff panels.
//
// Those panels sign in with the custom admin OTP session, not Supabase Auth, so direct
// supabase-js queries run as `anon` — RLS returns nothing and writes are silently dropped.
// adminDb records the same query chain and sends it to the `admin-db` edge function,
// which checks the admin session + role and replays it with the service role.
//
//   import { adminDb } from '../../lib/adminDb'
//   const { data, error, count } = await adminDb.from('payout_requests').select('*').eq('status', 'pending')
//
// Supports the supabase-js methods the panels use; returns the same { data, error, count, status }.

import { getAdminToken } from './adminAuth'

const SUPABASE_URL      = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY

const OPS = ['select', 'insert', 'update', 'upsert', 'delete']
const CHAIN = [
  'eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'is', 'in',
  'contains', 'containedBy', 'overlaps', 'or', 'not', 'filter', 'match', 'textSearch',
  'order', 'limit', 'range', 'single', 'maybeSingle',
]

async function run(payload) {
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/admin-db`, {
      method: 'POST',
      headers: {
        'Content-Type':  'application/json',
        'apikey':        SUPABASE_ANON_KEY,
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
        'x-admin-token': getAdminToken() || '',
      },
      body: JSON.stringify(payload),
    })
    const out = await res.json().catch(() => null)
    if (!out || typeof out !== 'object') {
      return { data: null, count: null, status: res.status, error: { message: `admin-db: HTTP ${res.status}` } }
    }
    if (out.error) console.warn(`[adminDb] ${payload.op} ${payload.table}:`, out.error.message)
    return { data: out.data ?? null, error: out.error ?? null, count: out.count ?? null, status: out.status ?? res.status }
  } catch (e) {
    return { data: null, count: null, status: 0, error: { message: e?.message || 'Network error' } }
  }
}

// Many panel handlers await a write without checking { error } and then show a success toast, so a
// refused write looked like it worked. Every failed write is announced here; the panels listen for
// 'brandior:admin-write-failed' and show it (see useAdminWriteFailures in AdminPanel/ManagerPanel/StaffPanel).
// Excluded: audit-log inserts (they run after the action, not something the admin acted on) and
// email_logs (best-effort side log written after KYC/payout decisions; the table does not exist in
// production, so reporting it would show a false "Not saved" after a decision that did save).
export const ADMIN_WRITE_FAILED = 'brandior:admin-write-failed'
const WRITE_OPS = new Set(['insert', 'update', 'upsert', 'delete'])
const NOT_REPORTED = new Set(['admin_audit_log', 'email_logs'])
async function runAndReport(payload) {
  const out = await run(payload)
  if (out.error && WRITE_OPS.has(payload.op) && !NOT_REPORTED.has(payload.table) && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ADMIN_WRITE_FAILED, {
      detail: { table: payload.table, op: payload.op, message: out.error.message || 'Save failed' },
    }))
  }
  return out
}

class AdminQuery {
  constructor(table) {
    this.table = table
    this.op = null
    this.args = []
    this.chain = []
    this._promise = null
  }
  then(resolve, reject) {
    if (!this._promise) this._promise = runAndReport({ table: this.table, op: this.op || 'select', args: this.args, chain: this.chain })
    return this._promise.then(resolve, reject)
  }
  catch(reject)  { return this.then(undefined, reject) }
  finally(fn)    { return this.then(v => { fn?.(); return v }, e => { fn?.(); throw e }) }
}

for (const op of OPS) {
  AdminQuery.prototype[op] = function (...args) {
    // .insert(...).select() → "return the rows": a chained select, not a new op
    if (op === 'select' && this.op) { this.chain.push(['select', ...args]); return this }
    this.op = op
    this.args = args
    return this
  }
}
for (const m of CHAIN) {
  AdminQuery.prototype[m] = function (...args) { this.chain.push([m, ...args]); return this }
}

export const adminDb = {
  from: table => new AdminQuery(table),
}

// Admin/manager write to ANOTHER user's profile (verify, suspend, restrict, grant pitches, …).
// Goes through admin-db (admin session + role checked server-side, write audit-logged).
// Never use saveProfile() here: that is the signed-in user's own-row upsert, which RLS rejects
// for other users — those admin writes were being silently dropped.
export function adminUpdateProfile(userId, fields) {
  return adminDb.from('profiles').update(fields).eq('id', userId)
}

// Some tables (collabs, rate_cards) have no foreign key to profiles, so PostgREST embeds
// like `creator:profiles!creator_id(...)` fail. Fetch the profiles separately instead:
//   await attachProfiles(rows, 'creator_id', 'creator', 'full_name, handle')
export async function attachProfiles(rows, fkColumn, as, columns) {
  if (!rows?.length) return rows || []
  const ids = [...new Set(rows.map(r => r[fkColumn]).filter(Boolean))]
  if (!ids.length) return rows
  const { data } = await adminDb.from('profiles').select(`id, ${columns}`).in('id', ids)
  const byId = Object.fromEntries((data || []).map(p => [p.id, p]))
  return rows.map(r => ({ ...r, [as]: byId[r[fkColumn]] || null }))
}
