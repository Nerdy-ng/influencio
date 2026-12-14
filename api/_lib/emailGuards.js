// Shared guards for the email endpoints (2026-12-10 exposure audit: both were open relays that sent
// Brandior-branded email with caller-chosen content to any address).

const VALIDATE_TIMEOUT_MS = 6000
const ADMIN_ROLES = new Set(['admin', 'manager', 'super admin', 'superadmin'])

// Admin panel session (x-admin-token) validated by the admin-validate-session Edge Function. Fails closed.
export async function authorizeAdmin(token, { fetchImpl = fetch, env = process.env } = {}) {
  if (typeof token !== 'string' || token.length < 8 || token.length > 512) return 401
  const url = env.SUPABASE_URL, key = env.SUPABASE_ANON_KEY
  if (!url || !key) return 503
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), VALIDATE_TIMEOUT_MS)
  try {
    const r = await fetchImpl(`${url}/functions/v1/admin-validate-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}` },
      body: JSON.stringify({ token }),
      signal: ctrl.signal,
    })
    const data = await r.json().catch(() => ({}))
    if (!r.ok || !data || data.ok !== true) return 401
    const role = typeof data.role === 'string' ? data.role.toLowerCase().trim() : ''
    return ADMIN_ROLES.has(role) ? 200 : 403
  } catch {
    return 503
  } finally {
    clearTimeout(timer)
  }
}

// The signed-in Supabase user behind a "Bearer <access token>" header, or null.
export async function getSupabaseUser(authHeader, { fetchImpl = fetch, env = process.env } = {}) {
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) return null
  const url = env.SUPABASE_URL, key = env.SUPABASE_ANON_KEY
  if (!url || !key) return null
  try {
    const r = await fetchImpl(`${url}/auth/v1/user`, { headers: { apikey: key, Authorization: authHeader } })
    if (!r.ok) return null
    const user = await r.json().catch(() => null)
    return user && typeof user.id === 'string' && typeof user.email === 'string' ? user : null
  } catch {
    return null
  }
}

export function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

// Button links may only point at Brandior.
export function safeBrandiorUrl(u) {
  try {
    const url = new URL(String(u))
    const ok = url.protocol === 'https:' && /(^|\.)brandior\.africa$/i.test(url.hostname)
    return ok ? url.toString() : null
  } catch {
    return null
  }
}
