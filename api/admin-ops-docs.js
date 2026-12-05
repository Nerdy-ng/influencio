// GET /api/admin-ops-docs            → the Operations & Recovery catalogue (titles, categories, sources; no content)
// GET /api/admin-ops-docs?id=<doc>   → one document, including its Markdown
//
// SUPER ADMIN ONLY, enforced HERE on the server: the request must carry the admin session token (header
// x-admin-token, as the admin panel stores it), which is validated by the existing `admin-validate-session` Edge
// Function; its role must be "super admin" / "superadmin" (the same rule as AdminPanel's isSuperAdmin). Anything else
// gets 401/403 and no content. The documents live only in this server bundle (api/_lib/opsDocs.generated.js); they are
// never shipped in the client JavaScript and have no public URL.
//
// Documentation only: this endpoint reads static text. It runs nothing (no backup, restore, rollback, migration,
// deployment or OTA action) and accepts no input other than a document id.
import { OPS_DOCS } from './_lib/opsDocs.generated.js'

const SUPER_ADMIN_ROLES = new Set(['super admin', 'superadmin'])
const DOC_ID = /^[a-z0-9-]{1,64}$/
const VALIDATE_TIMEOUT_MS = 6000

export function isSuperAdminRole(role) {
  return typeof role === 'string' && SUPER_ADMIN_ROLES.has(role.toLowerCase().trim())
}

// Returns { status, role } — status 200 only for a valid super-admin session.
export async function authorize(token, { fetchImpl = fetch, env = process.env } = {}) {
  if (typeof token !== 'string' || token.length < 8 || token.length > 512) return { status: 401 }
  const url = env.SUPABASE_URL, key = env.SUPABASE_ANON_KEY
  if (!url || !key) return { status: 503 }                       // fail closed when not configured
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
    if (!r.ok || !data || data.ok !== true) return { status: 401 }
    return isSuperAdminRole(data.role) ? { status: 200, role: data.role } : { status: 403 }
  } catch {
    return { status: 503 }                                        // validator unreachable: fail closed
  } finally {
    clearTimeout(timer)
  }
}

function catalogue() {
  return {
    generatedFrom: OPS_DOCS.generatedFrom,
    categories: OPS_DOCS.categories,
    docs: OPS_DOCS.docs.map(({ markdown, ...meta }) => meta),
  }
}

const MESSAGES = { 401: 'Admin session required', 403: 'Super admin access required', 503: 'Documentation service unavailable' }

export function createHandler(deps = {}) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store, private')
    res.setHeader('X-Robots-Tag', 'noindex, nofollow')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Method not allowed' }) }
    const raw = req.headers?.['x-admin-token']
    const token = Array.isArray(raw) ? raw[0] : raw
    const auth = await authorize(token, deps)
    if (auth.status !== 200) return res.status(auth.status).json({ error: MESSAGES[auth.status] || 'Forbidden' })
    const id = req.query?.id
    if (id === undefined) return res.status(200).json(catalogue())
    if (typeof id !== 'string' || !DOC_ID.test(id)) return res.status(400).json({ error: 'Invalid document id' })
    const doc = OPS_DOCS.docs.find(d => d.id === id)
    if (!doc) return res.status(404).json({ error: 'Document not found' })
    return res.status(200).json({ doc })
  }
}

export default createHandler()
