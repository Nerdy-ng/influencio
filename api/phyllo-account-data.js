import { phylloFetch, requestUser, checkPhylloUserOwner, checkAccountOwner, FAIL_MESSAGES } from './_lib/phylloGuards.js'

// Profile and engagement figures for one of the signed-in user's own connected social accounts.
export function createHandler({ fetchImpl = fetch, env = process.env } = {}) {
  const deps = { fetchImpl, env }
  const fail = (res, code) => res.status(code).json({ error: FAIL_MESSAGES[code] || FAIL_MESSAGES[403] })
  return async function handler(req, res) {
    if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })

    const user = await requestUser(req, deps)
    if (!user) return fail(res, 401)

    const { user_id, account_id } = req.query || {}
    const owner = await checkPhylloUserOwner(user.id, user_id, deps)
    if (owner !== 200) return fail(res, owner)
    const account = await checkAccountOwner(user_id, account_id, deps)
    if (account !== 200) return fail(res, account)

    try {
      const q = `account_id=${encodeURIComponent(account_id)}&user_id=${encodeURIComponent(user_id)}`
      const [profileRes, engagementRes] = await Promise.all([
        phylloFetch(`/v1/profiles?${q}`, deps),
        phylloFetch(`/v1/social/analytics/1d?${q}`, deps),
      ])

      const profile = (profileRes.status === 200 && profileRes.data?.data?.[0]) || {}
      const engagement = (engagementRes.status === 200 && engagementRes.data?.data?.[0]) || {}

      res.json({
        handle: profile.url || profile.username || '',
        followers: profile.follower_count || 0,
        engagement_rate: engagement.engagement_rate || profile.engagement_rate || 0,
        full_name: profile.full_name || '',
        profile_pic: profile.image_url || '',
        platform: profile.work_platform?.name || '',
      })
    } catch {
      res.status(500).json({ error: 'Failed to fetch account data' })
    }
  }
}

export default createHandler()
