// Social accounts are entered manually (no Phyllo connect) and stored in
// profiles.socials as a flat map of handles — the same shape the mobile app
// (EditProfileScreen) writes:
//   { instagram: 'name', tiktok: 'name', youtube: 'name', twitter: 'name', facebook: 'name' }
//
// Older web code wrote an array of { platform: 'Instagram', handle, followers, engagement,
// connected, color }. Rows in both shapes exist, so every reader goes through
// toSocialMap() / toSocialList(), which accept either.

export const SOCIAL_PLATFORMS = [
  { key: 'instagram', label: 'Instagram',   legacy: 'Instagram', color: '#E1306C', prefix: 'instagram.com/', base: 'https://instagram.com/' },
  { key: 'tiktok',    label: 'TikTok',      legacy: 'TikTok',    color: '#010101', prefix: 'tiktok.com/@',   base: 'https://www.tiktok.com/@' },
  { key: 'youtube',   label: 'YouTube',     legacy: 'YouTube',   color: '#FF0000', prefix: 'youtube.com/@',  base: 'https://www.youtube.com/@' },
  { key: 'twitter',   label: 'X (Twitter)', legacy: 'Twitter/X', color: '#1DA1F2', prefix: 'x.com/',         base: 'https://x.com/' },
  { key: 'facebook',  label: 'Facebook',    legacy: 'Facebook',  color: '#1877F2', prefix: 'facebook.com/',  base: 'https://facebook.com/' },
]

const NAME_TO_KEY = {
  instagram: 'instagram', tiktok: 'tiktok', youtube: 'youtube',
  'twitter/x': 'twitter', twitter: 'twitter', x: 'twitter', 'x (twitter)': 'twitter',
  facebook: 'facebook',
}

const EMPTY_MAP = () => Object.fromEntries(SOCIAL_PLATFORMS.map(p => [p.key, '']))

// "https://www.instagram.com/@name/?hl=en" / "@name" / " name " → "name"
export function cleanHandle(value) {
  let v = String(value ?? '').trim()
  if (!v) return ''
  v = v.replace(/^https?:\/\//i, '').replace(/^(www\.|m\.)/i, '')
  v = v.replace(/^(instagram\.com|tiktok\.com|youtube\.com|x\.com|twitter\.com|facebook\.com|fb\.com)\//i, '')
  v = v.split(/[?#]/)[0].replace(/\/+$/, '')
  v = v.replace(/^@/, '')
  return v
}

// Any stored shape → { instagram, tiktok, youtube, twitter, facebook } (strings, '' when empty)
export function toSocialMap(raw) {
  const out = EMPTY_MAP()
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const key = NAME_TO_KEY[String(item?.platform ?? '').toLowerCase().trim()]
      if (key && item?.handle) out[key] = cleanHandle(item.handle)
    }
  } else if (raw && typeof raw === 'object') {
    for (const p of SOCIAL_PLATFORMS) {
      if (typeof raw[p.key] === 'string') out[p.key] = raw[p.key].trim()
    }
  }
  return out
}

// Any stored shape → display list. Keeps the legacy field names (platform, handle,
// followers, engagement, connected, color) so older UI keeps rendering.
export function toSocialList(raw) {
  const map = toSocialMap(raw)
  const legacy = Array.isArray(raw) ? raw : []
  return SOCIAL_PLATFORMS.map(p => {
    const old = legacy.find(i => NAME_TO_KEY[String(i?.platform ?? '').toLowerCase().trim()] === p.key) || {}
    const handle = map[p.key]
    return {
      key: p.key,
      platform: p.legacy,
      label: p.label,
      color: p.color,
      handle,
      url: handle ? p.base + cleanHandle(handle) : '',
      followers: old.followers || '',
      engagement: old.engagement || '',
      connected: false,
    }
  })
}

export const filledSocialCount = raw => Object.values(toSocialMap(raw)).filter(Boolean).length

// Legacy platform names ('Instagram', 'Twitter/X', …) for platforms the creator filled in.
// profiles.platforms is used by creator search filters.
export const filledPlatformNames = raw => {
  const map = toSocialMap(raw)
  return SOCIAL_PLATFORMS.filter(p => map[p.key]).map(p => p.legacy)
}
