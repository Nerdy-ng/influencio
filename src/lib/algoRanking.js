// Brandior canonical creator ranking — V1
// Phase 2 Architecture: 5 trigger-maintained signals, DB-persisted config

// Profile-completion ranking (launch mode). Each switched-on item counts equally; a creator's
// completion is the share of those items they have filled in. Admins pick the items in
// Admin → Algorithm Control.
export const COMPLETION_ITEMS = [
  { key: 'photo',         label: 'Profile photo' },
  { key: 'name',          label: 'Name' },
  { key: 'handle',        label: 'Profile link (@handle)' },
  { key: 'bio',           label: 'Bio' },
  { key: 'location',      label: 'Location' },
  { key: 'niches',        label: 'Niches' },
  { key: 'content_types', label: 'Content types' },
  { key: 'socials',       label: 'Social accounts' },
  { key: 'portfolio',     label: 'Portfolio or featured video' },
  { key: 'rates',         label: 'Rate card with prices' },
]
const ALL_COMPLETION_ITEMS = Object.fromEntries(COMPLETION_ITEMS.map(i => [i.key, true]))

export const ALGO_DEFAULTS = {
  // 'completion' = rank by profile completion (weighted score breaks ties)
  // 'score'      = rank by the weighted score only
  ranking_mode: 'completion',
  completion_items: { ...ALL_COMPLETION_ITEMS },
  // Verification is not a ranking signal (decided 2026-12-10). Previous 35/30/15/12/8 rescaled without it.
  weights: { rating: 41, tier: 35, spark: 14, activity: 10 },
  activity_window_days: 90,
  newcomer_boost_enabled: false,
  newcomer_boost_days: 90,
  newcomer_boost_pct: 5,
}

function parseCompletionItems(raw) {
  const out = { ...ALL_COMPLETION_ITEMS }
  if (raw && typeof raw === 'object') {
    for (const k of Object.keys(out)) if (typeof raw[k] === 'boolean') out[k] = raw[k]
  }
  return Object.values(out).some(Boolean) ? out : { ...ALL_COMPLETION_ITEMS }
}

const TIER_NORM = {
  'champion': 1.00,
  'pro':      0.65,
  'rising':   0.30,
  'spark':    0.10,
}

export function validateWeights(w) {
  if (!w || typeof w !== 'object') return false
  const keys = ['rating', 'tier', 'spark', 'activity']
  for (const k of keys) {
    if (!Number.isFinite(Number(w[k])) || Number(w[k]) < 0) return false
  }
  const total = keys.reduce((s, k) => s + Number(w[k]), 0)
  return Math.abs(total - 100) < 0.5
}

// Saved configs from before 2026-12-10 include a 'verified' weight (the five summed to 100). Drop it and
// rescale the other four to 100 so their proportions are kept.
function withoutVerified(w) {
  if (!w || typeof w !== 'object' || w.verified === undefined) return w
  const keys = ['rating', 'tier', 'spark', 'activity']
  const total = keys.reduce((s, k) => s + (Number(w[k]) || 0), 0)
  if (!(total > 0)) return w
  return Object.fromEntries(keys.map(k => [k, Math.round(((Number(w[k]) || 0) / total) * 1000) / 10]))
}

export function parseAlgoConfig(raw) {
  if (!raw || typeof raw !== 'object') return { ...ALGO_DEFAULTS }
  const ranking = {
    ranking_mode:     raw.ranking_mode === 'score' ? 'score' : 'completion',
    completion_items: parseCompletionItems(raw.completion_items),
  }
  const w = withoutVerified(raw.weights)
  if (!validateWeights(w)) return { ...ALGO_DEFAULTS, ...ranking }
  return {
    ...ranking,
    weights: {
      rating:   Number(w.rating),
      tier:     Number(w.tier),
      spark:    Number(w.spark),
      activity: Number(w.activity),
    },
    activity_window_days:   Number.isFinite(Number(raw.activity_window_days)) && raw.activity_window_days >= 1 ? Number(raw.activity_window_days) : 90,
    newcomer_boost_enabled: raw.newcomer_boost_enabled === true,
    newcomer_boost_days:    Number.isFinite(Number(raw.newcomer_boost_days)) ? Number(raw.newcomer_boost_days) : 90,
    newcomer_boost_pct:     Number.isFinite(Number(raw.newcomer_boost_pct)) ? Number(raw.newcomer_boost_pct) : 5,
  }
}

// creator shape expected:
//   avgRating (0-5), tier (null|'spark'|'rising'|'pro'|'champion'),
//   sparkEarned (bool),   (verification is deliberately NOT a ranking signal)
//   updatedAt (ISO string|null), createdAt (ISO string|null)
export function calcScore(creator, config) {
  const cfg = config || ALGO_DEFAULTS
  const w = cfg.weights

  const rating_norm   = Math.min(1, Math.max(0, (Number(creator.avgRating) || 0) / 5))
  const tier_norm     = TIER_NORM[creator.tier] ?? 0
  const spark_norm    = creator.sparkEarned ? 1 : 0

  let activity_norm = 0
  if (creator.updatedAt) {
    const days = (Date.now() - new Date(creator.updatedAt).getTime()) / 86400000
    activity_norm = Math.max(0, 1 - days / (cfg.activity_window_days || 90))
  }

  let score =
    rating_norm   * ((w.rating   || 0) / 100) +
    tier_norm     * ((w.tier     || 0) / 100) +
    spark_norm    * ((w.spark    || 0) / 100) +
    activity_norm * ((w.activity || 0) / 100)

  if (cfg.newcomer_boost_enabled && creator.createdAt) {
    const daysSinceJoin = (Date.now() - new Date(creator.createdAt).getTime()) / 86400000
    if (daysSinceJoin < (cfg.newcomer_boost_days || 90)) {
      score += (cfg.newcomer_boost_pct || 5) / 100
    }
  }

  return Math.min(1, Math.max(0, Number.isFinite(score) ? score : 0))
}

// Profile completion — creator shape expected:
//   photo (url|null), name, handle, bio, location, niches[], contentTypes[], platforms[],
//   portfolioCount (number), featuredVideo (string|null), hasRates (bool)
const filled = v => typeof v === 'string' ? v.trim().length > 0 : !!v
const COMPLETION_CHECKS = {
  photo:         c => filled(c.photo),
  name:          c => filled(c.name),
  handle:        c => filled(c.handle),
  bio:           c => filled(c.bio),
  location:      c => filled(c.location),
  niches:        c => (c.niches || []).length > 0,
  content_types: c => (c.contentTypes || []).length > 0,
  socials:       c => (c.platforms || []).length > 0,
  portfolio:     c => (Number(c.portfolioCount) || 0) > 0 || filled(c.featuredVideo),
  rates:         c => !!c.hasRates,
}

// → { pct: 0–100, missing: [labels] } over the items switched on in config
export function profileCompletion(creator, config) {
  const items = (config || ALGO_DEFAULTS).completion_items || ALL_COMPLETION_ITEMS
  const active = COMPLETION_ITEMS.filter(i => items[i.key])
  if (!active.length) return { pct: 0, missing: [] }
  const missing = active.filter(i => !COMPLETION_CHECKS[i.key](creator)).map(i => i.label)
  return { pct: Math.round(((active.length - missing.length) / active.length) * 100), missing }
}

// Build the ranking fields from a profiles row (+ whether the creator has a priced rate card)
export function rankingFieldsFromProfile(p, hasRates) {
  return {
    photo: p.creator_avatar_url || p.avatar_url || null,
    name: p.full_name, handle: p.handle, bio: p.bio, location: p.location,
    niches: p.niches || [], contentTypes: p.content_types || [], platforms: p.platforms || [],
    portfolioCount: Array.isArray(p.portfolio) ? p.portfolio.length : 0,
    featuredVideo: p.featured_video || null,
    hasRates: !!hasRates,
  }
}

// Sorts a copy of the list for "Most relevant", following the admin's ranking mode
export function rankCreators(list, config) {
  const cfg = config || ALGO_DEFAULTS
  const scored = list.map(c => ({
    c,
    pct: cfg.ranking_mode === 'score' ? 0 : profileCompletion(c, cfg).pct,
    score: calcScore(c, cfg),
  }))
  scored.sort((a, b) => (b.pct - a.pct) || (b.score - a.score))
  return scored.map(x => x.c)
}

// Module-level cache — loaded once per web session
let _cachedConfig = null

export async function loadAlgoConfig(supabaseClient) {
  if (_cachedConfig) return _cachedConfig
  try {
    const { data } = await supabaseClient
      .from('site_settings')
      .select('value')
      .eq('key', 'app_config')
      .maybeSingle()
    if (data?.value) {
      const parsed = JSON.parse(data.value)
      _cachedConfig = parseAlgoConfig(parsed?.algo)
    }
  } catch {}
  return _cachedConfig ?? { ...ALGO_DEFAULTS }
}

export function invalidateAlgoCache() {
  _cachedConfig = null
}
