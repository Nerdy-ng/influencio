// Shared checks for the Phyllo endpoints: a signed-in Brandior user may only act on their own Phyllo user,
// as recorded by Phyllo itself (external_id = Brandior user id), and on accounts connected to that user.
import { getSupabaseUser } from './emailGuards.js'

export const PHYLLO_BASE_URL = 'https://api.staging.getphyllo.com'
const PHYLLO_TIMEOUT_MS = 10000
const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const isPhylloId = (s) => typeof s === 'string' && ID_RE.test(s)

// Basic auth header, or null when the credentials are not configured (callers then answer 503).
export function phylloAuth(env = process.env) {
  const id = env.PHYLLO_CLIENT_ID, secret = env.PHYLLO_CLIENT_SECRET
  if (!id || !secret) return null
  return `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`
}

export async function phylloFetch(path, { fetchImpl = fetch, env = process.env, method = 'GET', body } = {}) {
  const auth = phylloAuth(env)
  if (!auth) return { status: 503, data: null }
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), PHYLLO_TIMEOUT_MS)
  try {
    const r = await fetchImpl(`${PHYLLO_BASE_URL}${path}`, {
      method,
      headers: { Authorization: auth, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: ctrl.signal,
    })
    const data = await r.json().catch(() => null)
    return { status: r.status, data }
  } catch {
    return { status: 502, data: null }
  } finally {
    clearTimeout(timer)
  }
}

// The signed-in user behind the request's "Authorization: Bearer <access token>" header, or null.
export function requestUser(req, deps) {
  return getSupabaseUser(req?.headers?.authorization, deps)
}

// 200 when the Phyllo user belongs to this Brandior user, 403 when it doesn't, 502/503 when Phyllo can't say.
export async function checkPhylloUserOwner(brandiorUserId, phylloUserId, deps) {
  if (!isPhylloId(phylloUserId)) return 400
  const { status, data } = await phylloFetch(`/v1/users/${phylloUserId}`, deps)
  if (status === 503 || status === 502) return status
  if (status === 404) return 403
  if (status !== 200 || !data) return 502
  return data.external_id === brandiorUserId ? 200 : 403
}

// 200 when the connected account belongs to that Phyllo user, 403 when it doesn't.
export async function checkAccountOwner(phylloUserId, accountId, deps) {
  if (!isPhylloId(accountId)) return 400
  const { status, data } = await phylloFetch(`/v1/accounts/${accountId}`, deps)
  if (status === 503 || status === 502) return status
  if (status === 404) return 403
  if (status !== 200 || !data) return 502
  return data.user?.id === phylloUserId ? 200 : 403
}

export const FAIL_MESSAGES = {
  400: 'Invalid request.',
  401: 'Please sign in again.',
  403: 'Not allowed.',
  502: 'Social account service unavailable. Please try again.',
  503: 'Social account service unavailable. Please try again.',
}
