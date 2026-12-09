// Creator naming (decided 2026-12-09) — shared by creator Settings and the admin panel so the rules match.
//  • Display name — PUBLIC, chosen by the creator, stored in profiles.full_name. Letters and spaces only
//    (accented / tone-marked letters such as "Adébáyọ̀" are fine), 2–40 characters. Set once; later
//    changes go through support (admin panel).
//  • Profile link — profiles.handle → /creators/<handle>, lowercase letters, 3–30. Set once; support changes it.
//  • First / last name — PRIVATE (owner-only columns, not readable by brands); admins see them.
// \p{M} = combining marks, so tone-marked Yoruba/Igbo letters count as letters.
export const DISPLAY_RE  = /^\p{L}[\p{L}\p{M} ]*$/u
export const OFFICIAL_RE = /^\p{L}[\p{L}\p{M} -]*$/u

export const cleanName = (s) => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim()

export function displayNameError(name) {
  const n = cleanName(name)
  if (!n) return 'Add a display name.'
  if (!DISPLAY_RE.test(n)) return 'Display name can only contain letters and spaces — no numbers or special characters.'
  if (Array.from(n.replace(/[\s\p{M}]/gu, '')).length < 2) return 'Display name needs at least 2 letters.'
  if (Array.from(n).length > 40) return 'Display name must be 40 characters or fewer.'
  return ''
}

export function officialNameError(first, last) {
  const f = cleanName(first), l = cleanName(last)
  if (!f && !l) return ''
  if (!f || !l) return 'Add both your first name and your last name.'
  if (!OFFICIAL_RE.test(f) || !OFFICIAL_RE.test(l)) return 'Names can only contain letters, spaces and hyphens.'
  if (f.length > 50 || l.length > 50) return 'Names must be 50 characters or fewer.'
  return ''
}

// "Glow With Amaka" → "glowwithamaka"  ("Adébáyọ̀" → "adebayo"): accents dropped, lowercase letters only.
export const linkFromName = (s) => cleanName(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z]/g, '')

export function linkError(link) {
  if (!/^[a-z]+$/.test(link)) return 'Your link can only contain lowercase letters.'
  if (link.length < 3 || link.length > 30) return 'Your link must be 3–30 letters.'
  return ''
}

// Some stored handles start with "@" — the link itself never does.
export const bareHandle = (h) => String(h ?? '').trim().replace(/^@+/, '')
