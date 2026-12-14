// Shared checks for the waitlist endpoints: they act only on what the waitlist table actually holds.
// The table is readable only with the server key, so a missing key fails closed (503).

const LOOKUP_TIMEOUT_MS = 6000
export const WELCOME_WINDOW_MS = 15 * 60 * 1000

export function normalizeEmail(e) {
  if (typeof e !== 'string') return null
  const v = e.trim().toLowerCase()
  return v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : null
}

// { ok: true, row } (row is null when the address is not on the waitlist) or { ok: false } when it can't be checked.
export async function findWaitlistRow(email, { fetchImpl = fetch, env = process.env } = {}) {
  const url = env.SUPABASE_URL, key = env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return { ok: false }
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), LOOKUP_TIMEOUT_MS)
  try {
    const r = await fetchImpl(
      `${url}/rest/v1/waitlist?select=email,name,role,industry,created_at&email=eq.${encodeURIComponent(email)}&limit=1`,
      { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: ctrl.signal },
    )
    if (!r.ok) return { ok: false }
    const rows = await r.json().catch(() => null)
    if (!Array.isArray(rows)) return { ok: false }
    return { ok: true, row: rows[0] || null }
  } catch {
    return { ok: false }
  } finally {
    clearTimeout(timer)
  }
}

// First name for the greeting: letters (any language), apostrophes and hyphens only, else "there".
export function safeFirstName(name) {
  const first = String(name ?? '').trim().split(/\s+/)[0] || ''
  return /^\p{L}[\p{L}'’-]{0,39}$/u.test(first) ? first : 'there'
}

export function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}
