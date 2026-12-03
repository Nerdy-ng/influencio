// Creator tiers — one list for the whole website, matching the database and the mobile app.
// The server sets profiles.tier automatically (_award_spark_internal / _compute_creator_tier_internal):
//   spark    — profile complete (name, photo, niche, portfolio, wallet, rate card)
//   rising   — 3 paid collabs
//   pro      — 10 paid collabs with 3+ brands
//   champion — 25 paid collabs with 6+ brands
// No tier (null) means the creator hasn't earned one yet → show no tier badge.
export const CREATOR_TIERS = [
  { value: 'spark',    label: 'Spark',    color: '#F72585', diamond: false, desc: 'Profile complete and ready to collaborate with brands.' },
  { value: 'rising',   label: 'Rising',   color: '#a78bfa', diamond: true,  desc: '3+ paid collabs completed on Brandior.' },
  { value: 'pro',      label: 'Pro',      color: '#60a5fa', diamond: true,  desc: '10+ paid collabs with at least 3 brands.' },
  { value: 'champion', label: 'Champion', color: '#D4AF37', diamond: true,  desc: '25+ paid collabs with at least 6 brands. Among the most trusted on Brandior.' },
]

const RANK = Object.fromEntries(CREATOR_TIERS.map((t, i) => [t.value, i + 1]))

// The tier's display info, or null when the creator has no (recognised) tier
export function getCreatorTier(tier) {
  return CREATOR_TIERS.find(t => t.value === tier) || null
}

// true when `tier` is `min` or higher (e.g. tierAtLeast(c.tier, 'rising'))
export function tierAtLeast(tier, min) {
  return (RANK[tier] || 0) >= (RANK[min] || Infinity)
}
