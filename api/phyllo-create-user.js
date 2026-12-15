import { phylloFetch, phylloAuth, requestUser, FAIL_MESSAGES } from './_lib/phylloGuards.js'

// Creates (or finds) the Phyllo user for the signed-in Brandior user. The Phyllo external_id is always the
// caller's own Brandior user id.
export function createHandler({ fetchImpl = fetch, env = process.env } = {}) {
  const deps = { fetchImpl, env }
  return async function handler(req, res) {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

    const user = await requestUser(req, deps)
    if (!user) return res.status(401).json({ error: FAIL_MESSAGES[401] })
    if (!phylloAuth(env)) return res.status(503).json({ error: FAIL_MESSAGES[503] })

    const body = req.body || {}
    if (body.user_id !== undefined && body.user_id !== user.id) return res.status(403).json({ error: FAIL_MESSAGES[403] })
    const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 80) : 'Brandior User'

    try {
      const created = await phylloFetch('/v1/users', { ...deps, method: 'POST', body: { name, external_id: user.id } })

      // If a Phyllo user already exists for this Brandior user, return it instead
      if (created.status !== 200 && created.status !== 201 && created.data?.error?.error_code === 'user_exists_with_external_id') {
        const list = await phylloFetch(`/v1/users?external_id=${encodeURIComponent(user.id)}`, deps)
        const existing = list.data?.data?.find((u) => u.external_id === user.id)
        if (existing) return res.json({ phyllo_user_id: existing.id, external_id: existing.external_id })
      }

      if (created.status !== 200 && created.status !== 201) {
        return res.status(502).json({ error: 'Failed to create Phyllo user' })
      }
      res.json({ phyllo_user_id: created.data.id, external_id: created.data.external_id })
    } catch {
      res.status(500).json({ error: 'Failed to create Phyllo user' })
    }
  }
}

export default createHandler()
