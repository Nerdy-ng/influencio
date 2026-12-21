// Compares the bank account name on a withdrawal with the creator's verified name (Terms 8.6).
// Information for the admin only: it never blocks or approves anything.
//
// Case, spacing, punctuation, accents and word order are ignored. Nigerian bank names often add a middle
// name or use initials ("OBI A. CHINEDU"), so extra words on one side, or an initial standing for a word,
// still count as the same person's name.

const TITLES = new Set(['mr', 'mrs', 'ms', 'miss', 'dr', 'chief', 'alhaji', 'alhaja', 'pastor', 'engr', 'prof', 'barr', 'mallam'])

// "  Ọ̀kafor-Obi, ADA  " → ['okafor', 'obi', 'ada']
export function nameWords(name) {
  return String(name ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z]+/g, ' ')
    .split(' ')
    .filter(w => w && !TITLES.has(w))
}

// Every word in `few` is in `many` (an initial in `few` matches a word in `many` starting with it, and the other way).
function covered(few, many) {
  const left = [...many]
  for (const w of few) {
    let i = left.indexOf(w)
    if (i < 0 && w.length === 1) i = left.findIndex(m => m[0] === w)
    if (i < 0) i = left.findIndex(m => m.length === 1 && w[0] === m)
    if (i < 0) return false
    left.splice(i, 1)
  }
  return true
}

// → 'same'      the same words (any order / case / spacing)
//   'similar'   one name has extra words or initials but every word of the shorter one is in the longer one
//   'different' a word on each side has no match: show the hint
//   'unknown'   one of the names is missing
export function compareNames(bankName, verifiedName) {
  const a = nameWords(bankName)
  const b = nameWords(verifiedName)
  if (!a.length || !b.length) return 'unknown'
  const sa = [...a].sort().join(' ')
  const sb = [...b].sort().join(' ')
  if (sa === sb) return 'same'
  const [few, many] = a.length <= b.length ? [a, b] : [b, a]
  return covered(few, many) ? 'similar' : 'different'
}

// identity_verifications rows → the most recent verified name, or null.
//   rows: { verified_first_name, verified_last_name, verified_at, status }
export function latestVerifiedName(rows) {
  const ok = (Array.isArray(rows) ? rows : [])
    .filter(r => r && r.status === 'verified' && (String(r.verified_first_name ?? '').trim() || String(r.verified_last_name ?? '').trim()))
    .sort((x, y) => String(y.verified_at ?? '').localeCompare(String(x.verified_at ?? '')))
  if (!ok.length) return null
  const r = ok[0]
  return [r.verified_first_name, r.verified_last_name].map(s => String(s ?? '').trim()).filter(Boolean).join(' ')
}
