// Pure filter/search logic for Find Creators + Marketplace (no React, no Supabase — unit-testable).
// Filtering runs in the browser over the full creator list so the filter options can be built from
// the values creators actually saved, instead of fixed lists that drift out of sync with the forms.

export const normalize = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim()

// Search: name, handle or niche. "@ada" searches handles only (handles are stored with and without "@").
export function matchesSearch(creator, term) {
  const handleOnly = term.startsWith('@')
  const t = term.replace(/^@+/, '')
  if (!t) return true
  const handle = normalize(creator.handle).replace(/^@+/, '')
  if (handleOnly) return handle.includes(t)
  return normalize(creator.name).includes(t)
    || handle.includes(t)
    || (creator.niches || []).some(n => normalize(n).includes(t))
}

// Some creators typed a city instead of a state — group them under the state.
const CITY_TO_STATE = {
  'Port Harcourt': 'Rivers', 'Ibadan': 'Oyo', 'Uyo': 'Akwa Ibom', 'Ilorin': 'Kwara', 'Ikeja': 'Lagos',
  'Lekki': 'Lagos', 'Benin City': 'Edo', 'Benin': 'Edo', 'Warri': 'Delta', 'Asaba': 'Delta',
  'Owerri': 'Imo', 'Calabar': 'Cross River', 'Abeokuta': 'Ogun', 'Jos': 'Plateau', 'Awka': 'Anambra',
  'Onitsha': 'Anambra', 'Akure': 'Ondo', 'Osogbo': 'Osun', 'Minna': 'Niger', 'Abakaliki': 'Ebonyi',
}

// Saved location formats: "City, State, Nigeria" (with a city), "State, Nigeria" (no city), and older
// free-typed values ("Lagos ", "Port Harcourt", "Enugu, Nigeria.", ", Nigeria").
// Splits into its parts, tidying stray spaces/full stops and dropping a trailing country.
export function parseLocation(location) {
  const parts = String(location ?? '').split(',').map(s => s.replace(/\s+/g, ' ').trim().replace(/\.+$/, '')).filter(Boolean)
  let country = null
  if (parts.length && /^nigeria$/i.test(parts[parts.length - 1])) country = parts.pop()
  if (parts.length >= 2) return { city: parts[0], state: parts[parts.length - 1], country }
  return { city: null, state: parts[0] || null, country }
}

// The state used by the Find Creators location filter.
// "Lekki, Lagos, Nigeria" → "Lagos"; "Lagos, Nigeria", "Lagos ", "lagos" → "Lagos";
// "FCT Abuja, Nigeria" → "Abuja"; "Port Harcourt" (a city typed as the state) → "Rivers"; ", Nigeria" / "" → null
export function locationState(location) {
  const raw = (parseLocation(location).state || '').replace(/^FCT\s+/i, '')
  if (!raw) return null
  const name = raw.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ')
  return CITY_TO_STATE[name] || name
}

// What brands see: "Lekki, Lagos" with a city, "Lagos" without one (country left off — Nigeria only).
export function displayLocation(location) {
  const { city, state } = parseLocation(location)
  return [city, state].filter(Boolean).join(', ')
}

// Distinct values with how many creators have each, most common first.
function tally(values) {
  const counts = new Map()
  values.forEach(v => { if (v) counts.set(v, (counts.get(v) || 0) + 1) })
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([value]) => value)
}

// Options for the filter panel, built from the loaded creators. A filter whose data no creator has
// filled in yet (tier, gender, age, language, followers) is hidden until real values exist.
export function buildFilterOptions(creators) {
  const uniq = (arr) => [...new Set(arr || [])]                 // count each creator once per value
  return {
    niches:       tally(creators.flatMap(c => uniq(c.niches))),
    contentTypes: tally(creators.flatMap(c => uniq(c.contentTypes))),
    platforms:    tally(creators.flatMap(c => uniq(c.platforms))),
    languages:    tally(creators.flatMap(c => uniq(c.languages))),
    locations:    tally(creators.map(c => locationState(c.location))),
    genders:      tally(creators.map(c => c.gender)),
    hasTier:      creators.some(c => c.tier),
    hasGender:    creators.some(c => c.gender),
    hasAge:       creators.some(c => c.age),
    hasFollowers: creators.some(c => c.totalFollowers > 0),
  }
}

const overlaps = (have, wanted) => wanted.some(w => (have || []).includes(w))

export function applyCreatorFilters(creators, f) {
  const min = Number(f.minPrice) || 0
  const max = Number(f.maxPrice) || 0
  const term = normalize(f.search)
  return creators.filter(c => {
    if (term && !matchesSearch(c, term)) return false
    if (f.availableOnly && !c.availableForHire) return false
    if (f.niches?.length       && !overlaps(c.niches, f.niches)) return false
    if (f.platforms?.length    && !overlaps(c.platforms, f.platforms)) return false
    if (f.contentTypes?.length && !overlaps(c.contentTypes, f.contentTypes)) return false
    if (f.languages?.length    && !overlaps(c.languages, f.languages)) return false
    if (f.tiers?.length        && !f.tiers.includes(c.tier)) return false
    if (f.genders?.length      && !f.genders.includes(c.gender)) return false
    if (f.locations?.length    && !f.locations.includes(locationState(c.location))) return false
    // A price range only matches creators who have actually set a price (no rate card = no price, not ₦0).
    if ((min || max) && !(c.minPrice > 0)) return false
    if (min && c.minPrice < min) return false
    if (max && c.minPrice > max) return false
    if (f.followerRanges?.length && !f.followerRanges.some(r => c.totalFollowers >= r.min && c.totalFollowers <= r.max)) return false
    if (f.ageRanges?.length && !(c.age && f.ageRanges.some(r => c.age >= r.min && c.age <= r.max))) return false
    return true
  })
}
