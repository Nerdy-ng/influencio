import { phylloFetch, requestUser, checkPhylloUserOwner, FAIL_MESSAGES } from './_lib/phylloGuards.js'

const ALLOWED_PRODUCTS = new Set(['IDENTITY', 'ENGAGEMENT'])

// Connect token for the signed-in user's own Phyllo user.
export function createHandler({ fetchImpl = fetch, env = process.env } = {}) {
  const deps = { fetchImpl, env }
  return async function handler(req, res) {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

    const user = await requestUser(req, deps)
    if (!user) return res.status(401).json({ error: FAIL_MESSAGES[401] })

    const { phyllo_user_id, products } = req.body || {}
    const owner = await checkPhylloUserOwner(user.id, phyllo_user_id, deps)
    if (owner !== 200) return res.status(owner).json({ error: FAIL_MESSAGES[owner] || FAIL_MESSAGES[403] })

    const wanted = Array.isArray(products) ? products.filter((p) => ALLOWED_PRODUCTS.has(p)) : []

    try {
      const r = await phylloFetch('/v1/sdk-tokens', {
        ...deps,
        method: 'POST',
        body: { user_id: phyllo_user_id, products: wanted.length ? wanted : ['IDENTITY', 'ENGAGEMENT'] },
      })
      if (r.status !== 200 && r.status !== 201) return res.status(502).json({ error: 'Failed to generate SDK token' })
      res.json({ sdk_token: r.data.sdk_token, expires_at: r.data.expires_at })
    } catch {
      res.status(500).json({ error: 'Failed to generate SDK token' })
    }
  }
}

export default createHandler()
