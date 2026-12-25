// Delivery-deadline helpers for Collabs.
//
// New briefs store the deadline as an ISO date (YYYY-MM-DD) from a date picker.
// Older briefs may hold free text ("in 2 weeks", "ASAP") — those are shown as-is
// and never treated as overdue, because we can't tell when they pass.

export function deadlineDate(v) {
  if (!v) return null
  // Only treat a plain ISO date (YYYY-MM-DD) as a real, comparable deadline.
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.trim())) {
    const d = new Date(v.trim() + 'T00:00:00')
    return isNaN(d.getTime()) ? null : d
  }
  return null
}

// Pretty label. ISO dates become "10 Jul 2026"; free text is returned unchanged.
export function formatDeadline(v) {
  const d = deadlineDate(v)
  if (!d) return typeof v === 'string' ? v : ''
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

// True only once the whole deadline day has fully passed (end of that day, local time).
export function isPastDeadline(v) {
  const d = deadlineDate(v)
  if (!d) return false
  const endOfDay = new Date(d)
  endOfDay.setHours(23, 59, 59, 999)
  return Date.now() > endOfDay.getTime()
}
