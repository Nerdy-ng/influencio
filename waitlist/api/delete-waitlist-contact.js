import { findWaitlistRow, normalizeEmail } from './_lib/waitlistGuards.js'

const AUDIENCE_CREATORS = '44dedbc3-8ded-4ca8-a079-0e48b8e7566f'
const AUDIENCE_BRANDS   = '933656fe-8f8c-47dc-97a9-7fd5e53a6f37'

async function removeFromAudience(ctx, audienceId, email) {
  const res = await ctx.fetchImpl(`https://api.resend.com/audiences/${audienceId}/contacts`, {
    method: 'GET',
    headers: { 'Authorization': `Bearer ${ctx.key}` },
  })
  const data = await res.json()
  const contact = data?.data?.find(c => c.email === email)
  if (!contact) return

  await ctx.fetchImpl(`https://api.resend.com/audiences/${audienceId}/contacts/${contact.id}`, {
    method: 'DELETE',
    headers: { 'Authorization': `Bearer ${ctx.key}` },
  })
}

// Database webhook for rows deleted from the waitlist: removes the address from the mailing list.
// It acts only when the address really is no longer on the waitlist.
export function createHandler({ fetchImpl = fetch, env = process.env } = {}) {
  return async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'content-type')
    if (req.method === 'OPTIONS') return res.status(200).end()
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

    const { type, old_record } = req.body || {}
    if (type !== 'DELETE' || !old_record?.email) {
      return res.status(200).json({ message: 'Not a delete event, skipped' })
    }
    const email = normalizeEmail(old_record.email)
    if (!email) return res.status(400).json({ error: 'Invalid request' })
    if (!env.RESEND_API_KEY) return res.status(503).json({ error: 'Unavailable' })

    const found = await findWaitlistRow(email, { fetchImpl, env })
    if (!found.ok) return res.status(503).json({ error: 'Unavailable' })
    if (found.row) return res.status(409).json({ error: 'Address is still on the waitlist' })

    try {
      const audienceId = old_record.role === 'creator' ? AUDIENCE_CREATORS : AUDIENCE_BRANDS
      await removeFromAudience({ fetchImpl, key: env.RESEND_API_KEY }, audienceId, email)
      return res.status(200).json({ message: 'Removed' })
    } catch {
      return res.status(500).json({ error: 'Failed' })
    }
  }
}

export default createHandler()
