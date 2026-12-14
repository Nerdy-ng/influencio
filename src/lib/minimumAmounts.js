// "Minimum amounts" admin screen: pure helpers (no React, no network) so they can be tested on their own.
// The server (admin-platform-minimums → admin_set_platform_minimums) enforces every rule again; these only give the
// admin a clear message before sending.

export const KINDS = ['booking', 'creator_rate', 'withdrawal'];

export const KIND_LABELS = {
  booking:      'Minimum booking (collab) amount',
  creator_rate: 'Minimum creator rate',
  withdrawal:   'Minimum withdrawal',
};

export const KIND_NOTES = {
  booking:      'First booking of a collaboration. Needs 30 days’ notice to users (Terms of Service 6.3).',
  creator_rate: 'Lowest price a creator can put on their rate card. Never lower than the booking minimum.',
  withdrawal:   'Lowest amount a creator can withdraw.',
};

// Same as the database (20261219000000); the server's own copy is the one that counts.
export const DEFAULT_LIMITS = {
  booking:      { min: 5000, max: 1000000, notice_days: 30 },
  creator_rate: { min: 5000, max: 1000000, notice_days: 0 },
  withdrawal:   { min: 1000, max: 100000,  notice_days: 0 },
  max_days_ahead: 366,
};

export const formatNaira = (n) => (n === null || n === undefined || n === '' || Number.isNaN(Number(n)))
  ? '—' : '₦' + Number(n).toLocaleString('en-NG');

/** Today's date in Lagos (UTC+1, no daylight saving) as YYYY-MM-DD. */
export function lagosToday(nowMs = Date.now()) {
  return new Date(nowMs + 3600_000).toISOString().slice(0, 10);
}

/** YYYY-MM-DD plus n days. */
export function addDays(day, n) {
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** A start timestamp from the server, shown as a Lagos calendar date (or "since launch" for the starting values). */
export function formatStart(startsAt) {
  if (!startsAt) return 'Since launch';
  return new Date(new Date(startsAt).getTime() + 3600_000).toISOString().slice(0, 10);
}

/** An empty form: one row per minimum. Booking always needs a date (30 days ahead by default). */
export function emptyForm(today, limits = DEFAULT_LIMITS) {
  const form = {};
  for (const k of KINDS) {
    const notice = limits[k]?.notice_days ?? 0;
    form[k] = { amount: '', when: notice > 0 ? 'date' : 'now', date: addDays(today, Math.max(notice, 1)) };
  }
  return form;
}

/**
 * Turns the form into the request's `changes` list. Rows with no amount are left out.
 * Returns { changes } or { error } (a plain-English message).
 */
export function buildChanges(form, { today, limits = DEFAULT_LIMITS, current = {} }) {
  const changes = [];
  for (const k of KINDS) {
    const row = form?.[k];
    if (!row || String(row.amount ?? '').trim() === '') continue;
    const raw = String(row.amount).replace(/[₦,\s]/g, '');
    if (!/^\d+(\.\d+)?$/.test(raw)) return { error: `${KIND_LABELS[k]}: enter an amount in naira.` };
    const amount = Number(raw);
    if (!Number.isInteger(amount)) return { error: `${KIND_LABELS[k]}: use whole naira (no kobo).` };
    const lim = limits[k] ?? DEFAULT_LIMITS[k];
    if (amount < lim.min || amount > lim.max) {
      return { error: `${KIND_LABELS[k]} must be between ${formatNaira(lim.min)} and ${formatNaira(lim.max)}.` };
    }
    const notice = lim.notice_days ?? 0;
    let starts_on = null;
    if (row.when === 'date' || notice > 0) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date ?? '')) return { error: `${KIND_LABELS[k]}: pick a start date.` };
      if (row.date < today) return { error: `${KIND_LABELS[k]}: the start date can’t be in the past.` };
      const latest = addDays(today, limits.max_days_ahead ?? DEFAULT_LIMITS.max_days_ahead);
      if (row.date > latest) return { error: `${KIND_LABELS[k]}: the start date can’t be after ${latest}.` };
      if (notice > 0 && row.date < addDays(today, notice)) {
        return { error: `${KIND_LABELS[k]} needs ${notice} days’ notice. The earliest start date is ${addDays(today, notice)}.` };
      }
      starts_on = row.date === today ? null : row.date;
    }
    if (starts_on === null && current[k] !== undefined && Number(current[k]) === amount) {
      return { error: `${KIND_LABELS[k]} is already ${formatNaira(amount)}.` };
    }
    changes.push({ kind: k, amount, starts_on });
  }
  if (changes.length === 0) return { error: 'Enter at least one new amount.' };
  return { changes };
}

/** One line per change, for the confirmation step. */
export function describeChanges(changes, current = {}) {
  return changes.map((c) => `${KIND_LABELS[c.kind]}: ${formatNaira(current[c.kind])} → ${formatNaira(c.amount)}, ` +
    (c.starts_on ? `from ${c.starts_on}` : 'starting immediately'));
}

/** A refusal from the server, in plain English. */
export function messageFor(reply) {
  const e = reply?.error;
  const label = KIND_LABELS[reply?.kind] ?? 'This minimum';
  switch (e) {
    case 'unauthorized':
    case 'session_expired':        return 'Your admin session has ended. Please sign in again.';
    case 'forbidden':              return 'Only admins can change minimum amounts.';
    case 'changed_since_loaded':   return 'Someone changed the minimum amounts since you opened this page. The page has been refreshed: check the amounts and try again.';
    case 'amount_out_of_range':    return `${label} must be between ${formatNaira(reply.min)} and ${formatNaira(reply.max)}.`;
    case 'whole_naira_only':       return `${label}: use whole naira (no kobo).`;
    case 'invalid_amount':         return `${label}: enter an amount in naira.`;
    case 'notice_required':        return `${label} needs ${reply.notice_days} days’ notice. The earliest start date is ${reply.earliest}.`;
    case 'start_in_past':          return `${label}: the start date can’t be in the past.`;
    case 'start_too_far':          return `${label}: the start date can’t be after ${reply.latest}.`;
    case 'invalid_start_date':     return `${label}: pick a valid start date.`;
    case 'already_scheduled_that_day': return `${label} already has a change starting on ${reply.starts_on}. Cancel that one first.`;
    case 'no_change':              return `${label} will already be ${formatNaira(reply.amount)} then. Nothing to change.`;
    case 'creator_rate_below_booking':
      return `The minimum creator rate can’t be lower than the minimum booking amount (from ${formatStart(reply.at)}: booking ${formatNaira(reply.booking)}, creator rate ${formatNaira(reply.creator_rate)}). Change both together.`;
    case 'reason_required':        return 'Write a short reason (at least 3 characters).';
    case 'already_started':        return 'That change has already started, so it can’t be cancelled. Make a new change instead.';
    case 'already_cancelled':      return 'That change was already cancelled.';
    case 'change_not_found':       return 'That change no longer exists. The page has been refreshed.';
    case 'duplicate_kind':
    case 'invalid_kind':
    case 'invalid_changes':
    case 'unexpected_fields':      return 'The request was not accepted. Refresh the page and try again.';
    default:                       return 'Something went wrong. Nothing was changed. Please try again.';
  }
}
