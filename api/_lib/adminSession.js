// Admin-panel session check for Vercel serverless functions. Files under api/_lib are not exposed as routes.
// Same rules as the backend (supabase/functions/_shared/adminSession.ts and admin-db): the x-admin-token is a
// non-revoked admin_sessions row active within the last 8 hours, and the role and status come from admin_users
// (source of truth), not from the session snapshot. Demoted, suspended or removed administrators are refused on
// their next call. Uses the service role server-side only; never returns session data to the caller.

const IDLE_MS = 8 * 60 * 60 * 1000
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * @returns {Promise<{ admin: { email: string, role: string, name: string } } | { error: string, status: number }>}
 * Never throws.
 */
export async function checkAdminSession(token, { url, serviceKey, allowedRoles, fetchFn = fetch }) {
  if (!token || !UUID_RE.test(token)) return { error: 'unauthorized', status: 401 }
  if (!url || !serviceKey) return { error: 'not_configured', status: 503 }
  const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` }
  try {
    const sRes = await fetchFn(`${url}/rest/v1/admin_sessions?id=eq.${token}&select=email,revoked_at,last_active_at`, { headers })
    if (!sRes.ok) return { error: 'unavailable', status: 503 }
    const [session] = await sRes.json()
    if (!session || session.revoked_at) return { error: 'unauthorized', status: 401 }
    if (Date.now() - new Date(session.last_active_at).getTime() > IDLE_MS) return { error: 'session_expired', status: 401 }

    const uRes = await fetchFn(`${url}/rest/v1/admin_users?email=eq.${encodeURIComponent(session.email)}&select=role,status,name`, { headers })
    if (!uRes.ok) return { error: 'unavailable', status: 503 }
    const [row] = await uRes.json()
    const role = String(row?.role ?? '').toLowerCase().trim()
    if (!row || !/^active$/i.test(row.status ?? 'Active') || !allowedRoles.has(role)) return { error: 'forbidden', status: 403 }
    return { admin: { email: session.email, role, name: row.name || session.email } }
  } catch {
    return { error: 'unavailable', status: 503 }
  }
}
